const DEFAULT_COST_RATIO = 0.7;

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

function isNonNegativeNumber(value) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function validateCreateOrderReport(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return "Request body must be a JSON object";
  }

  const orderId = parsePositiveId(body.order_id);
  if (orderId === null) {
    return "order_id must be a positive integer";
  }

  if (body.total_cost !== undefined && !isNonNegativeNumber(body.total_cost)) {
    return "total_cost must be a non-negative number";
  }

  const costRatio = body.cost_ratio === undefined ? DEFAULT_COST_RATIO : body.cost_ratio;
  if (typeof costRatio !== "number" || !Number.isFinite(costRatio) || costRatio < 0 || costRatio > 1) {
    return "cost_ratio must be a number between 0 and 1";
  }

  let unitCosts;
  if (body.unit_costs !== undefined) {
    if (!body.unit_costs || typeof body.unit_costs !== "object" || Array.isArray(body.unit_costs)) {
      return "unit_costs must be an object mapping product_id to non-negative unit cost";
    }
    unitCosts = {};
    for (const [key, val] of Object.entries(body.unit_costs)) {
      if (parsePositiveId(key) === null || !isNonNegativeNumber(val)) {
        return `unit_costs[${key}] must have a positive integer key and non-negative numeric value`;
      }
      unitCosts[key] = val;
    }
  }

  return {
    order_id: orderId,
    total_cost: body.total_cost,
    unit_costs: unitCosts,
    cost_ratio: costRatio
  };
}

function validateCreateProductReport(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return "Request body must be a JSON object";
  }

  const productId = parsePositiveId(body.product_id);
  if (productId === null) {
    return "product_id must be a positive integer";
  }

  let orderReportId = null;
  if (body.order_report_id !== undefined && body.order_report_id !== null) {
    orderReportId = parsePositiveId(body.order_report_id);
    if (orderReportId === null) {
      return "order_report_id must be a positive integer";
    }
  }

  if (body.cost !== undefined && !isNonNegativeNumber(body.cost)) {
    return "cost must be a non-negative number";
  }

  if (body.unit_cost !== undefined && !isNonNegativeNumber(body.unit_cost)) {
    return "unit_cost must be a non-negative number";
  }

  const costRatio = body.cost_ratio === undefined ? DEFAULT_COST_RATIO : body.cost_ratio;
  if (typeof costRatio !== "number" || !Number.isFinite(costRatio) || costRatio < 0 || costRatio > 1) {
    return "cost_ratio must be a number between 0 and 1";
  }

  return {
    product_id: productId,
    order_report_id: orderReportId,
    cost: body.cost,
    unit_cost: body.unit_cost,
    cost_ratio: costRatio
  };
}

function createReportsController(store, productsClient, ordersClient) {
  return {
    async listOrderReports(req, res, next) {
      let orderId;
      if (req.query.order_id !== undefined) {
        orderId = parsePositiveId(String(req.query.order_id));
        if (orderId === null) {
          return res.status(400).json({ error: "order_id query parameter must be a positive integer" });
        }
      }
      try {
        return res.json(await store(req.accessToken).listOrderReports(orderId));
      } catch (error) {
        return next(error);
      }
    },

    async getOrderReport(req, res, next) {
      const id = parsePositiveId(req.params.id);
      if (id === null) {
        return res.status(400).json({ error: "Order report id must be a positive integer" });
      }
      try {
        const reportStore = store(req.accessToken);
        const report = await reportStore.findOrderReportById(id);
        if (!report) {
          return res.status(404).json({ error: "Order report not found" });
        }
        const productReports = await reportStore.listProductReports({ order_report_id: id });
        return res.json({ ...report, product_reports: productReports });
      } catch (error) {
        return next(error);
      }
    },

    async createOrderReport(req, res, next) {
      const payload = validateCreateOrderReport(req.body);
      if (typeof payload === "string") {
        return res.status(400).json({ error: payload });
      }

      try {
        const order = await ordersClient.getOrder(payload.order_id, req.accessToken);
        if (!order) {
          return res.status(404).json({ error: `Order ${payload.order_id} not found` });
        }

        const items = Array.isArray(order.items) ? order.items : [];
        const totalRevenue = items.length > 0
          ? roundCurrency(items.reduce((sum, item) => sum + Number(item.total_price), 0))
          : roundCurrency(order.total_amount ?? 0);

        let totalCost;
        if (payload.total_cost !== undefined) {
          totalCost = roundCurrency(payload.total_cost);
        } else if (payload.unit_costs && items.length > 0) {
          totalCost = roundCurrency(
            items.reduce((sum, item) => {
              const unitCost = payload.unit_costs[String(item.product_id)] !== undefined
                ? payload.unit_costs[String(item.product_id)]
                : Number(item.unit_price) * payload.cost_ratio;
              return sum + unitCost * item.quantity;
            }, 0)
          );
        } else {
          totalCost = roundCurrency(totalRevenue * payload.cost_ratio);
        }

        const totalProfit = roundCurrency(totalRevenue - totalCost);

        const created = await store(req.accessToken).createOrderReport({
          order_id: payload.order_id,
          total_revenue: totalRevenue,
          total_cost: totalCost,
          total_profit: totalProfit
        });

        return res.status(201).json(created);
      } catch (error) {
        return next(error);
      }
    },

    async deleteOrderReport(req, res, next) {
      const id = parsePositiveId(req.params.id);
      if (id === null) {
        return res.status(400).json({ error: "Order report id must be a positive integer" });
      }
      try {
        return await store(req.accessToken).deleteOrderReport(id)
          ? res.status(204).end()
          : res.status(404).json({ error: "Order report not found" });
      } catch (error) {
        return next(error);
      }
    },

    async listProductReports(req, res, next) {
      const filters = {};
      if (req.query.product_id !== undefined) {
        const productId = parsePositiveId(String(req.query.product_id));
        if (productId === null) {
          return res.status(400).json({ error: "product_id query parameter must be a positive integer" });
        }
        filters.product_id = productId;
      }
      if (req.query.order_report_id !== undefined) {
        const orderReportId = parsePositiveId(String(req.query.order_report_id));
        if (orderReportId === null) {
          return res.status(400).json({ error: "order_report_id query parameter must be a positive integer" });
        }
        filters.order_report_id = orderReportId;
      }
      try {
        return res.json(await store(req.accessToken).listProductReports(filters));
      } catch (error) {
        return next(error);
      }
    },

    async getProductReport(req, res, next) {
      const id = parsePositiveId(req.params.id);
      if (id === null) {
        return res.status(400).json({ error: "Product report id must be a positive integer" });
      }
      try {
        const report = await store(req.accessToken).findProductReportById(id);
        return report
          ? res.json(report)
          : res.status(404).json({ error: "Product report not found" });
      } catch (error) {
        return next(error);
      }
    },

    async createProductReport(req, res, next) {
      const payload = validateCreateProductReport(req.body);
      if (typeof payload === "string") {
        return res.status(400).json({ error: payload });
      }

      try {
        const reportStore = store(req.accessToken);
        let linkedOrderReport = null;
        if (payload.order_report_id !== null) {
          linkedOrderReport = await reportStore.findOrderReportById(payload.order_report_id);
          if (!linkedOrderReport) {
            return res.status(404).json({ error: `Order report ${payload.order_report_id} not found` });
          }
        }

        const product = await productsClient.getProduct(payload.product_id, req.accessToken);
        if (!product) {
          return res.status(404).json({ error: `Product ${payload.product_id} not found` });
        }

        let matchingItems;
        if (linkedOrderReport) {
          const orderItems = await ordersClient.listOrderItems(
            req.accessToken,
            linkedOrderReport.order_id
          );
          matchingItems = orderItems.filter((item) => item.product_id === payload.product_id);
        } else {
          const [orders, allItems] = await Promise.all([
            ordersClient.listOrders(req.accessToken),
            ordersClient.listOrderItems(req.accessToken)
          ]);
          const cancelledOrderIds = new Set(
            orders.filter((order) => order.status === "cancelled").map((order) => order.id)
          );
          matchingItems = allItems.filter(
            (item) => item.product_id === payload.product_id && !cancelledOrderIds.has(item.order_id)
          );
        }

        const totalSold = matchingItems.reduce((sum, item) => sum + Number(item.quantity), 0);
        const revenue = roundCurrency(
          matchingItems.reduce((sum, item) => sum + Number(item.total_price), 0)
        );

        let cost;
        if (payload.cost !== undefined) {
          cost = roundCurrency(payload.cost);
        } else if (payload.unit_cost !== undefined) {
          cost = roundCurrency(payload.unit_cost * totalSold);
        } else {
          cost = roundCurrency(revenue * payload.cost_ratio);
        }

        const profit = roundCurrency(revenue - cost);

        const created = await reportStore.createProductReport({
          order_report_id: payload.order_report_id,
          product_id: payload.product_id,
          total_sold: totalSold,
          revenue,
          cost,
          profit
        });

        return res.status(201).json({
          ...created,
          product_name: product.name,
          stock_quantity: product.quantity
        });
      } catch (error) {
        return next(error);
      }
    },

    async deleteProductReport(req, res, next) {
      const id = parsePositiveId(req.params.id);
      if (id === null) {
        return res.status(400).json({ error: "Product report id must be a positive integer" });
      }
      try {
        return await store(req.accessToken).deleteProductReport(id)
          ? res.status(204).end()
          : res.status(404).json({ error: "Product report not found" });
      } catch (error) {
        return next(error);
      }
    }
  };
}

module.exports = { createReportsController };
