const VALID_STATUSES = new Set(["pending", "completed", "cancelled"]);
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function parsePositiveId(value) {
  if (typeof value === "number") {
    return Number.isSafeInteger(value) && value >= 1 ? value : null;
  }
  if (typeof value !== "string" || !/^[1-9]\d*$/.test(value)) {
    return null;
  }
  const id = Number(value);
  return Number.isSafeInteger(id) ? id : null;
}

function roundCurrency(value) {
  return Math.round(Number(value) * 100) / 100;
}

function validateCustomerName(value) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > 255) {
    return "customer_name must be a non-empty string of at most 255 characters";
  }
  return null;
}

function validateCustomerEmail(value) {
  if (typeof value !== "string" || value.trim().length > 255 || !EMAIL_PATTERN.test(value.trim())) {
    return "customer_email must be a valid email address of at most 255 characters";
  }
  return null;
}

function validateCreateOrder(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return "Request body must be a JSON object";
  }

  const nameError = validateCustomerName(body.customer_name);
  if (nameError) return nameError;

  const emailError = validateCustomerEmail(body.customer_email);
  if (emailError) return emailError;

  const status = body.status === undefined ? "pending" : body.status;
  if (typeof status !== "string" || !VALID_STATUSES.has(status)) {
    return "status must be one of: pending, completed, cancelled";
  }

  let items = [];
  if (body.items !== undefined) {
    if (!Array.isArray(body.items)) {
      return "items must be an array";
    }
    for (let i = 0; i < body.items.length; i++) {
      const item = body.items[i];
      if (!item || typeof item !== "object" || Array.isArray(item)) {
        return `items[${i}] must be an object`;
      }
      const productId = parsePositiveId(item.product_id);
      if (productId === null) {
        return `items[${i}].product_id must be a positive integer`;
      }
      if (!Number.isInteger(item.quantity) || item.quantity < 1) {
        return `items[${i}].quantity must be a positive integer`;
      }
      items.push({ product_id: productId, quantity: item.quantity });
    }
  }

  return {
    customer_name: body.customer_name.trim(),
    customer_email: body.customer_email.trim(),
    status,
    items
  };
}

function validateUpdateOrder(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return "Request body must be a JSON object";
  }

  if (typeof body.status !== "string" || !VALID_STATUSES.has(body.status)) {
    return "status must be one of: pending, completed, cancelled";
  }

  const fields = { status: body.status };

  if (body.customer_name !== undefined) {
    const nameError = validateCustomerName(body.customer_name);
    if (nameError) return nameError;
    fields.customer_name = body.customer_name.trim();
  }

  if (body.customer_email !== undefined) {
    const emailError = validateCustomerEmail(body.customer_email);
    if (emailError) return emailError;
    fields.customer_email = body.customer_email.trim();
  }

  return fields;
}

function validateCreateOrderItem(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return "Request body must be a JSON object";
  }

  const orderId = parsePositiveId(body.order_id);
  if (orderId === null) {
    return "order_id must be a positive integer";
  }

  const productId = parsePositiveId(body.product_id);
  if (productId === null) {
    return "product_id must be a positive integer";
  }

  if (!Number.isInteger(body.quantity) || body.quantity < 1) {
    return "quantity must be a positive integer";
  }

  return {
    order_id: orderId,
    product_id: productId,
    quantity: body.quantity
  };
}

function validateUpdateOrderItem(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return "Request body must be a JSON object";
  }

  if (!Number.isInteger(body.quantity) || body.quantity < 1) {
    return "quantity must be a positive integer";
  }

  const result = { quantity: body.quantity };
  if (body.product_id !== undefined) {
    const productId = parsePositiveId(body.product_id);
    if (productId === null) {
      return "product_id must be a positive integer";
    }
    result.product_id = productId;
  }

  return result;
}

function createOrdersController(store, productsClient) {
  async function recalculateOrderTotal(orderStore, orderId) {
    const items = await orderStore.listOrderItems(orderId);
    const totalAmount = roundCurrency(
      items.reduce((sum, item) => sum + Number(item.total_price), 0)
    );
    await orderStore.updateOrder(orderId, { total_amount: totalAmount });
    return totalAmount;
  }

  return {
    async listOrders(req, res, next) {
      try {
        return res.json(await store(req.accessToken).listOrders());
      } catch (error) {
        return next(error);
      }
    },

    async getOrder(req, res, next) {
      const id = parsePositiveId(req.params.id);
      if (id === null) {
        return res.status(400).json({ error: "Order id must be a positive integer" });
      }
      try {
        const orderStore = store(req.accessToken);
        const order = await orderStore.findOrderById(id);
        if (!order) {
          return res.status(404).json({ error: "Order not found" });
        }
        const items = await orderStore.listOrderItems(id);
        return res.json({ ...order, items });
      } catch (error) {
        return next(error);
      }
    },

    async createOrder(req, res, next) {
      const payload = validateCreateOrder(req.body);
      if (typeof payload === "string") {
        return res.status(400).json({ error: payload });
      }

      try {
        // Aggregate requested quantities per product_id for accurate stock verification
        const requestedByProduct = new Map();
        for (const item of payload.items) {
          requestedByProduct.set(
            item.product_id,
            (requestedByProduct.get(item.product_id) || 0) + item.quantity
          );
        }

        const productsById = new Map();
        for (const [productId, totalQty] of requestedByProduct.entries()) {
          const product = await productsClient.getProduct(productId, req.accessToken);
          if (!product) {
            return res.status(404).json({ error: `Product ${productId} not found` });
          }
          if (product.quantity < totalQty) {
            return res.status(409).json({
              error: `Insufficient stock for product ${product.name} (id=${productId}): available ${product.quantity}, requested ${totalQty}`
            });
          }
          productsById.set(productId, product);
        }

        const preparedItems = payload.items.map((item) => {
          const product = productsById.get(item.product_id);
          const unitPrice = roundCurrency(product.price);
          return {
            product_id: item.product_id,
            product_name: product.name,
            quantity: item.quantity,
            unit_price: unitPrice,
            total_price: roundCurrency(unitPrice * item.quantity)
          };
        });

        const totalAmount = roundCurrency(
          preparedItems.reduce((sum, item) => sum + item.total_price, 0)
        );

        const orderStore = store(req.accessToken);
        const order = await orderStore.createOrder({
          customer_name: payload.customer_name,
          customer_email: payload.customer_email,
          total_amount: totalAmount,
          status: payload.status
        });

        let createdItems = [];
        if (preparedItems.length > 0) {
          createdItems = await orderStore.createOrderItems(
            preparedItems.map((item) => ({ ...item, order_id: order.id }))
          );

          for (const [productId, totalQty] of requestedByProduct.entries()) {
            const product = productsById.get(productId);
            await productsClient.updateProduct(
              productId,
              { ...product, quantity: product.quantity - totalQty },
              req.accessToken
            );
          }
        }

        return res.status(201).json({ ...order, items: createdItems });
      } catch (error) {
        return next(error);
      }
    },

    async updateOrder(req, res, next) {
      const id = parsePositiveId(req.params.id);
      if (id === null) {
        return res.status(400).json({ error: "Order id must be a positive integer" });
      }
      const fields = validateUpdateOrder(req.body);
      if (typeof fields === "string") {
        return res.status(400).json({ error: fields });
      }
      try {
        const updated = await store(req.accessToken).updateOrder(id, fields);
        return updated
          ? res.json(updated)
          : res.status(404).json({ error: "Order not found" });
      } catch (error) {
        return next(error);
      }
    },

    async deleteOrder(req, res, next) {
      const id = parsePositiveId(req.params.id);
      if (id === null) {
        return res.status(400).json({ error: "Order id must be a positive integer" });
      }
      try {
        return await store(req.accessToken).deleteOrder(id)
          ? res.status(204).end()
          : res.status(404).json({ error: "Order not found" });
      } catch (error) {
        return next(error);
      }
    },

    async listOrderItems(req, res, next) {
      let orderId;
      if (req.query.order_id !== undefined) {
        orderId = parsePositiveId(String(req.query.order_id));
        if (orderId === null) {
          return res.status(400).json({ error: "order_id query parameter must be a positive integer" });
        }
      }
      try {
        return res.json(await store(req.accessToken).listOrderItems(orderId));
      } catch (error) {
        return next(error);
      }
    },

    async getOrderItem(req, res, next) {
      const id = parsePositiveId(req.params.id);
      if (id === null) {
        return res.status(400).json({ error: "Order item id must be a positive integer" });
      }
      try {
        const item = await store(req.accessToken).findOrderItemById(id);
        return item
          ? res.json(item)
          : res.status(404).json({ error: "Order item not found" });
      } catch (error) {
        return next(error);
      }
    },

    async createOrderItem(req, res, next) {
      const payload = validateCreateOrderItem(req.body);
      if (typeof payload === "string") {
        return res.status(400).json({ error: payload });
      }
      try {
        const orderStore = store(req.accessToken);
        const order = await orderStore.findOrderById(payload.order_id);
        if (!order) {
          return res.status(404).json({ error: "Order not found" });
        }

        const product = await productsClient.getProduct(payload.product_id, req.accessToken);
        if (!product) {
          return res.status(404).json({ error: `Product ${payload.product_id} not found` });
        }
        if (product.quantity < payload.quantity) {
          return res.status(409).json({
            error: `Insufficient stock for product ${product.name} (id=${payload.product_id}): available ${product.quantity}, requested ${payload.quantity}`
          });
        }

        const unitPrice = roundCurrency(product.price);
        const created = await orderStore.createOrderItem({
          order_id: payload.order_id,
          product_id: payload.product_id,
          product_name: product.name,
          quantity: payload.quantity,
          unit_price: unitPrice,
          total_price: roundCurrency(unitPrice * payload.quantity)
        });

        await productsClient.updateProduct(
          payload.product_id,
          { ...product, quantity: product.quantity - payload.quantity },
          req.accessToken
        );

        await recalculateOrderTotal(orderStore, payload.order_id);
        return res.status(201).json(created);
      } catch (error) {
        return next(error);
      }
    },

    async updateOrderItem(req, res, next) {
      const id = parsePositiveId(req.params.id);
      if (id === null) {
        return res.status(400).json({ error: "Order item id must be a positive integer" });
      }
      const payload = validateUpdateOrderItem(req.body);
      if (typeof payload === "string") {
        return res.status(400).json({ error: payload });
      }
      try {
        const orderStore = store(req.accessToken);
        const existing = await orderStore.findOrderItemById(id);
        if (!existing) {
          return res.status(404).json({ error: "Order item not found" });
        }

        const targetProductId = payload.product_id ?? existing.product_id;
        const product = await productsClient.getProduct(targetProductId, req.accessToken);
        if (!product) {
          return res.status(404).json({ error: `Product ${targetProductId} not found` });
        }

        if (targetProductId === existing.product_id) {
          const delta = payload.quantity - existing.quantity;
          if (delta > 0 && product.quantity < delta) {
            return res.status(409).json({
              error: `Insufficient stock for product ${product.name} (id=${targetProductId}): available ${product.quantity}, additional requested ${delta}`
            });
          }

          const unitPrice = roundCurrency(product.price);
          const updated = await orderStore.updateOrderItem(id, {
            product_id: targetProductId,
            product_name: product.name,
            quantity: payload.quantity,
            unit_price: unitPrice,
            total_price: roundCurrency(unitPrice * payload.quantity)
          });

          if (delta !== 0) {
            await productsClient.updateProduct(
              targetProductId,
              { ...product, quantity: product.quantity - delta },
              req.accessToken
            );
          }

          await recalculateOrderTotal(orderStore, existing.order_id);
          return res.json(updated);
        } else {
          if (product.quantity < payload.quantity) {
            return res.status(409).json({
              error: `Insufficient stock for product ${product.name} (id=${targetProductId}): available ${product.quantity}, requested ${payload.quantity}`
            });
          }

          const unitPrice = roundCurrency(product.price);
          const updated = await orderStore.updateOrderItem(id, {
            product_id: targetProductId,
            product_name: product.name,
            quantity: payload.quantity,
            unit_price: unitPrice,
            total_price: roundCurrency(unitPrice * payload.quantity)
          });

          await productsClient.updateProduct(
            targetProductId,
            { ...product, quantity: product.quantity - payload.quantity },
            req.accessToken
          );

          const oldProduct = await productsClient.getProduct(existing.product_id, req.accessToken);
          if (oldProduct) {
            await productsClient.updateProduct(
              existing.product_id,
              { ...oldProduct, quantity: oldProduct.quantity + existing.quantity },
              req.accessToken
            );
          }

          await recalculateOrderTotal(orderStore, existing.order_id);
          return res.json(updated);
        }
      } catch (error) {
        return next(error);
      }
    },

    async deleteOrderItem(req, res, next) {
      const id = parsePositiveId(req.params.id);
      if (id === null) {
        return res.status(400).json({ error: "Order item id must be a positive integer" });
      }
      try {
        const orderStore = store(req.accessToken);
        const existing = await orderStore.findOrderItemById(id);
        if (!existing) {
          return res.status(404).json({ error: "Order item not found" });
        }

        await orderStore.deleteOrderItem(id);
        await recalculateOrderTotal(orderStore, existing.order_id);
        return res.status(204).end();
      } catch (error) {
        return next(error);
      }
    }
  };
}

module.exports = { createOrdersController };
