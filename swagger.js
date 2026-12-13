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
    description: "Đăng nhập bằng Supabase Auth và kiểm tra access token."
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
            description: "Supabase JWT access token; cấu trúc JWT gồm header.payload.signature."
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
        summary: "Đăng nhập và nhận JWT access token",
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
        summary: "Kiểm tra access token",
        security: [{ bearerAuth: [] }],
        responses: {
          200: { description: "Token hợp lệ" },
          401: errorResponse
        }
      }
    },
    "/hello": {
      get: {
        summary: "Route cần xác thực mẫu",
        security: [{ bearerAuth: [] }],
        responses: {
          200: { description: "Token hợp lệ" },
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
    description: "CRUD sản phẩm. Các thao tác cần Supabase JWT access token."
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
        summary: "Lấy danh sách sản phẩm",
        responses: {
          200: {
            description: "Danh sách sản phẩm",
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
        summary: "Tạo sản phẩm",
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
            description: "Sản phẩm đã tạo",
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
        summary: "Lấy chi tiết sản phẩm",
        responses: {
          200: {
            description: "Sản phẩm",
            content: { "application/json": { schema: { $ref: "#/components/schemas/Product" } } }
          },
          400: errorResponse,
          401: errorResponse,
          404: errorResponse
        }
      },
      put: {
        summary: "Cập nhật toàn bộ sản phẩm",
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
            description: "Sản phẩm đã cập nhật",
            content: { "application/json": { schema: { $ref: "#/components/schemas/Product" } } }
          },
          400: errorResponse,
          401: errorResponse,
          404: errorResponse
        }
      },
      delete: {
        summary: "Xóa sản phẩm",
        responses: {
          204: { description: "Sản phẩm đã xóa" },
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
    description: "Quản lý đơn hàng và chi tiết đơn hàng, kiểm tra tồn kho qua Product Management service và xác thực bằng Supabase JWT."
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
        summary: "Lấy danh sách tất cả các đơn hàng",
        responses: {
          200: {
            description: "Danh sách đơn hàng",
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
        summary: "Tạo đơn hàng mới (kiểm tra tồn kho từ Product service)",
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
            description: "Đơn hàng đã tạo",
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
        summary: "Lấy thông tin chi tiết một đơn hàng",
        responses: {
          200: {
            description: "Chi tiết đơn hàng kèm danh sách mặt hàng",
            content: { "application/json": { schema: { $ref: "#/components/schemas/OrderWithItems" } } }
          },
          400: errorResponse,
          401: errorResponse,
          404: errorResponse
        }
      },
      put: {
        summary: "Cập nhật trạng thái đơn hàng",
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
            description: "Đơn hàng đã cập nhật",
            content: { "application/json": { schema: { $ref: "#/components/schemas/Order" } } }
          },
          400: errorResponse,
          401: errorResponse,
          404: errorResponse
        }
      },
      delete: {
        summary: "Xóa một đơn hàng",
        responses: {
          204: { description: "Đơn hàng đã xóa" },
          400: errorResponse,
          401: errorResponse,
          404: errorResponse
        }
      }
    },
    "/order_items": {
      get: {
        summary: "Lấy danh sách tất cả mặt hàng trong đơn hàng",
        parameters: [{
          name: "order_id",
          in: "query",
          required: false,
          schema: { type: "integer", minimum: 1 },
          description: "Lọc các mặt hàng theo ID đơn hàng"
        }],
        responses: {
          200: {
            description: "Danh sách mặt hàng",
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
        summary: "Tạo mặt hàng mới trong đơn hàng",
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
            description: "Mặt hàng đã tạo",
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
        summary: "Lấy thông tin chi tiết một mặt hàng",
        responses: {
          200: {
            description: "Chi tiết mặt hàng",
            content: { "application/json": { schema: { $ref: "#/components/schemas/OrderItem" } } }
          },
          400: errorResponse,
          401: errorResponse,
          404: errorResponse
        }
      },
      put: {
        summary: "Cập nhật mặt hàng trong đơn hàng",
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
            description: "Mặt hàng đã cập nhật",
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
        summary: "Xóa một mặt hàng trong đơn hàng",
        responses: {
          204: { description: "Mặt hàng đã xóa" },
          400: errorResponse,
          401: errorResponse,
          404: errorResponse
        }
      }
    }
  }
};

const orderReportSchema = {
  type: "object",
  properties: {
    id: { type: "integer", example: 1 },
    order_id: { type: "integer", example: 1 },
    total_revenue: { type: "number", format: "double", example: 159.9 },
    total_cost: { type: "number", format: "double", example: 111.93 },
    total_profit: { type: "number", format: "double", example: 47.97 }
  },
  required: ["id", "order_id", "total_revenue", "total_cost", "total_profit"]
};

const productReportSchema = {
  type: "object",
  properties: {
    id: { type: "integer", example: 1 },
    order_report_id: { type: "integer", nullable: true, example: 1 },
    product_id: { type: "integer", example: 1 },
    total_sold: { type: "integer", minimum: 0, example: 2 },
    revenue: { type: "number", format: "double", example: 159.9 },
    cost: { type: "number", format: "double", example: 111.93 },
    profit: { type: "number", format: "double", example: 47.97 },
    product_name: { type: "string", example: "Keyboard" },
    stock_quantity: { type: "integer", example: 10 }
  },
  required: ["id", "product_id", "total_sold", "revenue", "cost", "profit"]
};

const reportsSpec = {
  openapi: "3.0.3",
  info: {
    title: "SOA Reporting API",
    version: "1.0.0",
    description: "Dịch vụ báo cáo thống kê hàng tồn, số lượng bán, doanh thu, chi phí và lợi nhuận theo sản phẩm và đơn hàng."
  },
  servers: [{ url: "http://localhost:3003" }],
  components: {
    securitySchemes,
    schemas: {
      OrderReport: orderReportSchema,
      OrderReportDetail: {
        allOf: [
          { $ref: "#/components/schemas/OrderReport" },
          {
            type: "object",
            properties: {
              product_reports: {
                type: "array",
                items: { $ref: "#/components/schemas/ProductReport" }
              }
            }
          }
        ]
      },
      ProductReport: productReportSchema,
      CreateOrderReportInput: {
        type: "object",
        properties: {
          order_id: { type: "integer", minimum: 1, example: 1 },
          total_cost: { type: "number", minimum: 0, description: "Tùy chọn: tổng chi phí nhập trực tiếp" },
          cost_ratio: { type: "number", minimum: 0, maximum: 1, default: 0.7, description: "Tỷ lệ chi phí/doanh thu mặc định nếu không truyền total_cost" },
          unit_costs: {
            type: "object",
            additionalProperties: { type: "number", minimum: 0 },
            description: "Tùy chọn: bảng giá vốn đơn vị theo product_id"
          }
        },
        required: ["order_id"]
      },
      CreateProductReportInput: {
        type: "object",
        properties: {
          product_id: { type: "integer", minimum: 1, example: 1 },
          order_report_id: { type: "integer", minimum: 1, nullable: true, example: 1 },
          unit_cost: { type: "number", minimum: 0, description: "Tùy chọn: giá vốn đơn vị của sản phẩm" },
          cost: { type: "number", minimum: 0, description: "Tùy chọn: tổng chi phí nhập trực tiếp" },
          cost_ratio: { type: "number", minimum: 0, maximum: 1, default: 0.7 }
        },
        required: ["product_id"]
      },
      Error: errorResponse.content["application/json"].schema
    }
  },
  security: [{ bearerAuth: [] }],
  paths: {
    "/reports/products": {
      get: {
        summary: "Lấy danh sách tất cả các báo cáo theo sản phẩm",
        parameters: [
          { name: "product_id", in: "query", required: false, schema: { type: "integer", minimum: 1 } },
          { name: "order_report_id", in: "query", required: false, schema: { type: "integer", minimum: 1 } }
        ],
        responses: {
          200: {
            description: "Danh sách báo cáo sản phẩm",
            content: {
              "application/json": {
                schema: { type: "array", items: { $ref: "#/components/schemas/ProductReport" } }
              }
            }
          },
          400: errorResponse,
          401: errorResponse
        }
      },
      post: {
        summary: "Tạo báo cáo sản phẩm mới từ Product service và Order service",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/CreateProductReportInput" }
            }
          }
        },
        responses: {
          201: {
            description: "Báo cáo sản phẩm đã tạo",
            content: { "application/json": { schema: { $ref: "#/components/schemas/ProductReport" } } }
          },
          400: errorResponse,
          401: errorResponse,
          404: errorResponse,
          502: errorResponse
        }
      }
    },
    "/reports/products/{id}": {
      parameters: [{
        name: "id",
        in: "path",
        required: true,
        schema: { type: "integer", minimum: 1 }
      }],
      get: {
        summary: "Lấy chi tiết báo cáo cho một sản phẩm",
        responses: {
          200: {
            description: "Chi tiết báo cáo sản phẩm",
            content: { "application/json": { schema: { $ref: "#/components/schemas/ProductReport" } } }
          },
          400: errorResponse,
          401: errorResponse,
          404: errorResponse
        }
      },
      delete: {
        summary: "Xóa báo cáo sản phẩm",
        responses: {
          204: { description: "Báo cáo sản phẩm đã xóa" },
          400: errorResponse,
          401: errorResponse,
          404: errorResponse
        }
      }
    },
    "/reports/orders": {
      get: {
        summary: "Lấy danh sách tất cả các báo cáo theo đơn hàng",
        parameters: [
          { name: "order_id", in: "query", required: false, schema: { type: "integer", minimum: 1 } }
        ],
        responses: {
          200: {
            description: "Danh sách báo cáo đơn hàng",
            content: {
              "application/json": {
                schema: { type: "array", items: { $ref: "#/components/schemas/OrderReport" } }
              }
            }
          },
          400: errorResponse,
          401: errorResponse
        }
      },
      post: {
        summary: "Tạo báo cáo đơn hàng mới từ Order service",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/CreateOrderReportInput" }
            }
          }
        },
        responses: {
          201: {
            description: "Báo cáo đơn hàng đã tạo",
            content: { "application/json": { schema: { $ref: "#/components/schemas/OrderReport" } } }
          },
          400: errorResponse,
          401: errorResponse,
          404: errorResponse,
          502: errorResponse
        }
      }
    },
    "/reports/orders/{id}": {
      parameters: [{
        name: "id",
        in: "path",
        required: true,
        schema: { type: "integer", minimum: 1 }
      }],
      get: {
        summary: "Lấy chi tiết báo cáo cho một đơn hàng",
        responses: {
          200: {
            description: "Chi tiết báo cáo đơn hàng kèm các báo cáo sản phẩm liên kết",
            content: { "application/json": { schema: { $ref: "#/components/schemas/OrderReportDetail" } } }
          },
          400: errorResponse,
          401: errorResponse,
          404: errorResponse
        }
      },
      delete: {
        summary: "Xóa báo cáo đơn hàng",
        responses: {
          204: { description: "Báo cáo đơn hàng đã xóa" },
          400: errorResponse,
          401: errorResponse,
          404: errorResponse
        }
      }
    }
  }
};

const workflowSpec = {
  openapi: "3.0.3",
  info: {
    title: "SOA Sales Workflow & Client API",
    version: "1.0.0",
    description: "Kết nối quy trình mua hàng end-to-end qua Auth (:3000), Product (:3001), Order (:3002) và Reporting (:3003)."
  },
  servers: [{ url: "http://localhost:3004" }],
  components: {
    securitySchemes,
    schemas: {
      CheckoutInput: {
        type: "object",
        properties: {
          customer_name: { type: "string", example: "Nguyen Van A" },
          customer_email: { type: "string", format: "email", example: "a@example.com" },
          status: { type: "string", enum: ["pending", "completed", "cancelled"], default: "completed" },
          cost_ratio: { type: "number", minimum: 0, maximum: 1, default: 0.7 },
          unit_costs: {
            type: "object",
            additionalProperties: { type: "number", minimum: 0 }
          },
          items: {
            type: "array",
            minItems: 1,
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
        required: ["customer_name", "customer_email", "items"]
      },
      Error: errorResponse.content["application/json"].schema
    }
  },
  security: [{ bearerAuth: [] }],
  paths: {
    "/workflow/checkout": {
      post: {
        summary: "Thực thi toàn bộ quy trình mua hàng (Kiểm tra tồn kho -> Tạo đơn & chi tiết -> Cập nhật tồn kho -> Hoàn tất đơn -> Tạo báo cáo đơn hàng & sản phẩm)",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/CheckoutInput" }
            }
          }
        },
        responses: {
          201: { description: "Quy trình hoàn tất, trả về order, order_report, product_reports và steps trace" },
          400: errorResponse,
          401: errorResponse,
          404: errorResponse,
          409: errorResponse,
          502: errorResponse
        }
      }
    },
    "/workflow/dashboard": {
      get: {
        summary: "Tổng hợp thống kê bán hàng từ Product, Order và Reporting service",
        responses: {
          200: { description: "Dữ liệu tổng hợp (summary, products, orders, order_reports, product_reports)" },
          401: errorResponse,
          502: errorResponse
        }
      }
    }
  }
};

module.exports = { authSpec, productsSpec, ordersSpec, reportsSpec, workflowSpec };
