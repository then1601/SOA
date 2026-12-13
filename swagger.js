const securitySchemes = {
  bearerAuth: {
    type: "http",
    scheme: "bearer",
    bearerFormat: "JWT",
    description: "Paste the access token returned by POST /login (without the Bearer prefix)."
  }
};

const errorResponse = {
  description: "Error response",
  content: {
    "application/json": {
      schema: {
        type: "object",
        properties: { error: { type: "string" } },
        required: ["error"]
      }
    }
  }
};

const productSchema = {
  type: "object",
  properties: {
    id: { type: "integer", example: 1 },
    name: { type: "string", maxLength: 255, example: "Keyboard" },
    description: { type: "string", example: "Mechanical keyboard" },
    price: { type: "number", format: "double", minimum: 0, example: 79.95 },
    quantity: { type: "integer", minimum: 0, example: 12 },
    created_at: { type: "string", format: "date-time" },
    updated_at: { type: "string", format: "date-time" }
  },
  required: ["id", "name", "description", "price", "quantity", "created_at", "updated_at"]
};

const productInputSchema = {
  type: "object",
  properties: {
    name: { type: "string", minLength: 1, maxLength: 255, example: "Keyboard" },
    description: { type: "string", example: "Mechanical keyboard" },
    price: { type: "number", minimum: 0, maximum: 99999999.99, example: 79.95 },
    quantity: { type: "integer", minimum: 0, example: 12 }
  },
  required: ["name", "price", "quantity"]
};

const authSpec = {
  openapi: "3.0.3",
  info: {
    title: "SOA Authentication API",
    version: "1.0.0",
    description: "ÄÄƒng nháº­p báº±ng Supabase Auth vÃ  kiá»ƒm tra access token."
  },
  servers: [{ url: "http://localhost:3000" }],
  components: {
    securitySchemes,
    schemas: {
      TokenResponse: {
        type: "object",
        properties: {
          token: {
            type: "string",
            description: "Supabase JWT access token; cáº¥u trÃºc JWT gá»“m header.payload.signature."
          },
          tokenType: { type: "string", example: "bearer" },
          expiresIn: { type: "integer", example: 3600 }
        },
        required: ["token", "tokenType", "expiresIn"]
      },
      Error: errorResponse.content["application/json"].schema
    }
  },
  paths: {
    "/login": {
      post: {
        summary: "ÄÄƒng nháº­p vÃ  nháº­n JWT access token",
        security: [],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  email: { type: "string", format: "email", example: "student@example.com" },
                  password: { type: "string", format: "password" }
                },
                required: ["email", "password"]
              }
            }
          }
        },
        responses: {
          200: {
            description: "Login successful",
            content: { "application/json": { schema: { $ref: "#/components/schemas/TokenResponse" } } }
          },
          400: errorResponse,
          401: errorResponse,
          502: errorResponse
        }
      }
    },
    "/auth": {
      get: {
        summary: "Kiá»ƒm tra access token",
        security: [{ bearerAuth: [] }],
        responses: {
          200: { description: "Token há»£p lá»‡" },
          401: errorResponse
        }
      }
    },
    "/hello": {
      get: {
        summary: "Route cáº§n xÃ¡c thá»±c máº«u",
        security: [{ bearerAuth: [] }],
        responses: {
          200: { description: "Token há»£p lá»‡" },
          401: errorResponse
        }
      }
    }
  }
};

const productsSpec = {
  openapi: "3.0.3",
  info: {
    title: "SOA Product Management API",
    version: "1.0.0",
    description: "CRUD sáº£n pháº©m. CÃ¡c thao tÃ¡c cáº§n Supabase JWT access token."
  },
  servers: [{ url: "http://localhost:3001" }],
  components: {
    securitySchemes,
    schemas: {
      Product: productSchema,
      ProductInput: productInputSchema,
      Error: errorResponse.content["application/json"].schema
    }
  },
  security: [{ bearerAuth: [] }],
  paths: {
    "/products": {
      get: {
        summary: "Láº¥y danh sÃ¡ch sáº£n pháº©m",
        responses: {
          200: {
            description: "Danh sÃ¡ch sáº£n pháº©m",
            content: {
              "application/json": {
                schema: { type: "array", items: { $ref: "#/components/schemas/Product" } }
              }
            }
          },
          401: errorResponse
        }
      },
      post: {
        summary: "Táº¡o sáº£n pháº©m",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/ProductInput" }
            }
          }
        },
        responses: {
          201: {
            description: "Sáº£n pháº©m Ä‘Ã£ táº¡o",
            content: { "application/json": { schema: { $ref: "#/components/schemas/Product" } } }
          },
          400: errorResponse,
          401: errorResponse
        }
      }
    },
    "/products/{id}": {
      parameters: [{
        name: "id",
        in: "path",
        required: true,
        schema: { type: "integer", minimum: 1 }
      }],
      get: {
        summary: "Láº¥y chi tiáº¿t sáº£n pháº©m",
        responses: {
          200: {
            description: "Sáº£n pháº©m",
            content: { "application/json": { schema: { $ref: "#/components/schemas/Product" } } }
          },
          400: errorResponse,
          401: errorResponse,
          404: errorResponse
        }
      },
      put: {
        summary: "Cáº­p nháº­t toÃ n bá»™ sáº£n pháº©m",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/ProductInput" }
            }
          }
        },
        responses: {
          200: {
            description: "Sáº£n pháº©m Ä‘Ã£ cáº­p nháº­t",
            content: { "application/json": { schema: { $ref: "#/components/schemas/Product" } } }
          },
          400: errorResponse,
          401: errorResponse,
          404: errorResponse
        }
      },
      delete: {
        summary: "XÃ³a sáº£n pháº©m",
        responses: {
          204: { description: "Sáº£n pháº©m Ä‘Ã£ xÃ³a" },
          400: errorResponse,
          401: errorResponse,
          404: errorResponse
        }
      }
    }
  }
};

const orderItemSchema = {
  type: "object",
  properties: {
    id: { type: "integer", example: 1 },
    order_id: { type: "integer", example: 1 },
    product_id: { type: "integer", example: 1 },
    product_name: { type: "string", maxLength: 255, example: "Keyboard" },
    quantity: { type: "integer", minimum: 1, example: 2 },
    unit_price: { type: "number", format: "double", minimum: 0, example: 79.95 },
    total_price: { type: "number", format: "double", minimum: 0, example: 159.9 }
  },
  required: ["id", "order_id", "product_id", "product_name", "quantity", "unit_price", "total_price"]
};

const orderSchema = {
  type: "object",
  properties: {
    id: { type: "integer", example: 1 },
    customer_name: { type: "string", maxLength: 255, example: "Nguyen Van A" },
    customer_email: { type: "string", format: "email", maxLength: 255, example: "a@example.com" },
    total_amount: { type: "number", format: "double", minimum: 0, example: 159.9 },
    status: { type: "string", enum: ["pending", "completed", "cancelled"], example: "pending" },
    created_at: { type: "string", format: "date-time" },
    updated_at: { type: "string", format: "date-time" }
  },
  required: ["id", "customer_name", "customer_email", "total_amount", "status", "created_at", "updated_at"]
};

const orderWithItemsSchema = {
  allOf: [
    { $ref: "#/components/schemas/Order" },
    {
      type: "object",
      properties: {
        items: { type: "array", items: { $ref: "#/components/schemas/OrderItem" } }
      }
    }
  ]
};

const ordersSpec = {
  openapi: "3.0.3",
  info: {
    title: "SOA Order Management API",
    version: "1.0.0",
    description: "Quáº£n lÃ½ Ä‘Æ¡n hÃ ng vÃ  chi tiáº¿t Ä‘Æ¡n hÃ ng, kiá»ƒm tra tá»“n kho qua Product Management service vÃ  xÃ¡c thá»±c báº±ng Supabase JWT."
  },
  servers: [{ url: "http://localhost:3002" }],
  components: {
    securitySchemes,
    schemas: {
      Order: orderSchema,
      OrderWithItems: orderWithItemsSchema,
      OrderItem: orderItemSchema,
      CreateOrderInput: {
        type: "object",
        properties: {
          customer_name: { type: "string", minLength: 1, maxLength: 255, example: "Nguyen Van A" },
          customer_email: { type: "string", format: "email", maxLength: 255, example: "a@example.com" },
          status: { type: "string", enum: ["pending", "completed", "cancelled"], default: "pending" },
          items: {
            type: "array",
            items: {
              type: "object",
              properties: {
                product_id: { type: "integer", minimum: 1, example: 1 },
                quantity: { type: "integer", minimum: 1, example: 2 }
              },
              required: ["product_id", "quantity"]
            }
          }
        },
        required: ["customer_name", "customer_email"]
      },
      UpdateOrderInput: {
        type: "object",
        properties: {
          status: { type: "string", enum: ["pending", "completed", "cancelled"], example: "completed" },
          customer_name: { type: "string", minLength: 1, maxLength: 255 },
          customer_email: { type: "string", format: "email", maxLength: 255 }
        },
        required: ["status"]
      },
      CreateOrderItemInput: {
        type: "object",
        properties: {
          order_id: { type: "integer", minimum: 1, example: 1 },
          product_id: { type: "integer", minimum: 1, example: 1 },
          quantity: { type: "integer", minimum: 1, example: 2 }
        },
        required: ["order_id", "product_id", "quantity"]
      },
      UpdateOrderItemInput: {
        type: "object",
        properties: {
          product_id: { type: "integer", minimum: 1, example: 1 },
          quantity: { type: "integer", minimum: 1, example: 3 }
        },
        required: ["quantity"]
      },
      Error: errorResponse.content["application/json"].schema
    }
  },
  security: [{ bearerAuth: [] }],
  paths: {
    "/orders": {
      get: {
        summary: "Láº¥y danh sÃ¡ch táº¥t cáº£ cÃ¡c Ä‘Æ¡n hÃ ng",
        responses: {
          200: {
            description: "Danh sÃ¡ch Ä‘Æ¡n hÃ ng",
            content: {
              "application/json": {
                schema: { type: "array", items: { $ref: "#/components/schemas/Order" } }
              }
            }
          },
          401: errorResponse
        }
      },
      post: {
        summary: "Táº¡o Ä‘Æ¡n hÃ ng má»›i (kiá»ƒm tra tá»“n kho tá»« Product service)",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/CreateOrderInput" }
            }
          }
        },
        responses: {
          201: {
            description: "ÄÆ¡n hÃ ng Ä‘Ã£ táº¡o",
            content: { "application/json": { schema: { $ref: "#/components/schemas/OrderWithItems" } } }
          },
          400: errorResponse,
          401: errorResponse,
          404: errorResponse,
          409: errorResponse,
          502: errorResponse
        }
      }
    },
    "/orders/{id}": {
      parameters: [{
        name: "id",
        in: "path",
        required: true,
        schema: { type: "integer", minimum: 1 }
      }],
      get: {
        summary: "Láº¥y thÃ´ng tin chi tiáº¿t má»™t Ä‘Æ¡n hÃ ng",
        responses: {
          200: {
            description: "Chi tiáº¿t Ä‘Æ¡n hÃ ng kÃ¨m danh sÃ¡ch máº·t hÃ ng",
            content: { "application/json": { schema: { $ref: "#/components/schemas/OrderWithItems" } } }
          },
          400: errorResponse,
          401: errorResponse,
          404: errorResponse
        }
      },
      put: {
        summary: "Cáº­p nháº­t tráº¡ng thÃ¡i Ä‘Æ¡n hÃ ng",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/UpdateOrderInput" }
            }
          }
        },
        responses: {
          200: {
            description: "ÄÆ¡n hÃ ng Ä‘Ã£ cáº­p nháº­t",
            content: { "application/json": { schema: { $ref: "#/components/schemas/Order" } } }
          },
          400: errorResponse,
          401: errorResponse,
          404: errorResponse
        }
      },
      delete: {
        summary: "XÃ³a má»™t Ä‘Æ¡n hÃ ng",
        responses: {
          204: { description: "ÄÆ¡n hÃ ng Ä‘Ã£ xÃ³a" },
          400: errorResponse,
          401: errorResponse,
          404: errorResponse
        }
      }
    },
    "/order_items": {
      get: {
        summary: "Láº¥y danh sÃ¡ch táº¥t cáº£ máº·t hÃ ng trong Ä‘Æ¡n hÃ ng",
        parameters: [{
          name: "order_id",
          in: "query",
          required: false,
          schema: { type: "integer", minimum: 1 },
          description: "Lá»c cÃ¡c máº·t hÃ ng theo ID Ä‘Æ¡n hÃ ng"
        }],
        responses: {
          200: {
            description: "Danh sÃ¡ch máº·t hÃ ng",
            content: {
              "application/json": {
                schema: { type: "array", items: { $ref: "#/components/schemas/OrderItem" } }
              }
            }
          },
          400: errorResponse,
          401: errorResponse
        }
      },
      post: {
        summary: "Táº¡o máº·t hÃ ng má»›i trong Ä‘Æ¡n hÃ ng",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/CreateOrderItemInput" }
            }
          }
        },
        responses: {
          201: {
            description: "Máº·t hÃ ng Ä‘Ã£ táº¡o",
            content: { "application/json": { schema: { $ref: "#/components/schemas/OrderItem" } } }
          },
          400: errorResponse,
          401: errorResponse,
          404: errorResponse,
          409: errorResponse,
          502: errorResponse
        }
      }
    },
    "/order_items/{id}": {
      parameters: [{
        name: "id",
        in: "path",
        required: true,
        schema: { type: "integer", minimum: 1 }
      }],
      get: {
        summary: "Láº¥y thÃ´ng tin chi tiáº¿t má»™t máº·t hÃ ng",
        responses: {
          200: {
            description: "Chi tiáº¿t máº·t hÃ ng",
            content: { "application/json": { schema: { $ref: "#/components/schemas/OrderItem" } } }
          },
          400: errorResponse,
          401: errorResponse,
          404: errorResponse
        }
      },
      put: {
        summary: "Cáº­p nháº­t máº·t hÃ ng trong Ä‘Æ¡n hÃ ng",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/UpdateOrderItemInput" }
            }
          }
        },
        responses: {
          200: {
            description: "Máº·t hÃ ng Ä‘Ã£ cáº­p nháº­t",
            content: { "application/json": { schema: { $ref: "#/components/schemas/OrderItem" } } }
          },
          400: errorResponse,
          401: errorResponse,
          404: errorResponse,
          409: errorResponse,
          502: errorResponse
        }
      },
      delete: {
        summary: "XÃ³a má»™t máº·t hÃ ng trong Ä‘Æ¡n hÃ ng",
        responses: {
          204: { description: "Máº·t hÃ ng Ä‘Ã£ xÃ³a" },
          400: errorResponse,
          401: errorResponse,
          404: errorResponse
        }
      }
    }
  }
};

module.exports = { authSpec, productsSpec, ordersSpec };
