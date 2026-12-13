function createProductsClient(baseUrl = process.env.PRODUCTS_SERVICE_URL || "http://localhost:3001") {
  const normalizedBaseUrl = baseUrl.replace(/\/+$/, "");

  async function requestProductService(path, accessToken, options = {}) {
    let response;
    try {
      response = await fetch(`${normalizedBaseUrl}${path}`, {
        ...options,
        headers: {
          authorization: `Bearer ${accessToken}`,
          ...(options.headers || {})
        }
      });
    } catch (cause) {
      const error = new Error("Product service unavailable");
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
      const error = new Error(`Product service responded with status ${response.status}`);
      error.status = 502;
      throw error;
    }

    return response.json();
  }

  return {
    getProduct(id, accessToken) {
      return requestProductService(`/products/${id}`, accessToken);
    },

    updateProduct(id, product, accessToken) {
      return requestProductService(`/products/${id}`, accessToken, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: product.name,
          description: product.description ?? "",
          price: Number(product.price),
          quantity: product.quantity
        })
      });
    }
  };
}

module.exports = { createProductsClient };
