const { createClient } = require("@supabase/supabase-js");

function createOrdersStore(accessToken) {
  const url = (process.env.ORDERS_SUPABASE_URL || process.env.SUPABASE_URL || "").trim();
  const key = (process.env.ORDERS_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_PUBLISHABLE_KEY || "").trim();

  const client = createClient(url, key, {
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: false
    },
    global: {
      headers: { Authorization: `Bearer ${accessToken}` }
    }
  });

  async function unwrap(query) {
    const { data, error } = await query;
    if (error) {
      throw error;
    }
    return data;
  }

  return {
    listOrders() {
      return unwrap(client.from("orders").select("*").order("id"));
    },

    findOrderById(id) {
      return unwrap(client.from("orders").select("*").eq("id", id).maybeSingle());
    },

    createOrder(order) {
      return unwrap(client.from("orders").insert(order).select("*").single());
    },

    updateOrder(id, fields) {
      return unwrap(
        client.from("orders")
          .update({ ...fields, updated_at: new Date().toISOString() })
          .eq("id", id)
          .select("*")
          .maybeSingle()
      );
    },

    deleteOrder(id) {
      return unwrap(
        client.from("orders").delete().eq("id", id).select("id").maybeSingle()
      ).then((order) => order !== null);
    },

    listOrderItems(orderId) {
      let query = client.from("order_items").select("*");
      if (orderId !== undefined) {
        query = query.eq("order_id", orderId);
      }
      return unwrap(query.order("id"));
    },

    findOrderItemById(id) {
      return unwrap(client.from("order_items").select("*").eq("id", id).maybeSingle());
    },

    createOrderItems(items) {
      return unwrap(client.from("order_items").insert(items).select("*"));
    },

    createOrderItem(item) {
      return unwrap(client.from("order_items").insert(item).select("*").single());
    },

    updateOrderItem(id, fields) {
      return unwrap(
        client.from("order_items")
          .update(fields)
          .eq("id", id)
          .select("*")
          .maybeSingle()
      );
    },

    deleteOrderItem(id) {
      return unwrap(
        client.from("order_items").delete().eq("id", id).select("id").maybeSingle()
      ).then((item) => item !== null);
    }
  };
}

module.exports = { createOrdersStore };
