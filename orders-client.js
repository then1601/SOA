function createOrdersClient(baseUrl = process.env.ORDERS_SERVICE_URL || "http://localhost:3002") {
  const normalizedBaseUrl = baseUrl.replace(/\/+$/, "");

  async function requestOrderService(path, accessToken) {
    let response;
    try {
      response = await fetch(`${normalizedBaseUrl}${path}`, {
        headers: {
          authorization: `Bearer ${accessToken}`
        }
      });
    } catch (cause) {
      const error = new Error("Order service unavailable");
      error.status = 502;
      error.cause = cause;
      throw error;
    }

    if (response.status === 404) {
      return null;
    }

    if (response.status === 401) {
      const error = new Error("Invalid or expired token");
      error.status = 401;
      throw error;
    }

    if (!response.ok) {
      const error = new Error(`Order service responded with status ${response.status}`);
      error.status = 502;
      throw error;
    }

    return response.json();
  }

  return {
    listOrders(accessToken) {
      return requestOrderService("/orders", accessToken);
    },

    getOrder(id, accessToken) {
      return requestOrderService(`/orders/${id}`, accessToken);
    },

    listOrderItems(accessToken, orderId) {
      const query = orderId !== undefined ? `?order_id=${orderId}` : "";
      return requestOrderService(`/order_items${query}`, accessToken);
    }
  };
}

module.exports = { createOrdersClient };
