const { createClient } = require("@supabase/supabase-js");

function createReportsStore(accessToken) {
  const url = (process.env.REPORTS_SUPABASE_URL || process.env.SUPABASE_URL || "").trim();
  const key = (process.env.REPORTS_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_PUBLISHABLE_KEY || "").trim();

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
    listOrderReports(orderId) {
      let query = client.from("orders_reports").select("*");
      if (orderId !== undefined) {
        query = query.eq("order_id", orderId);
      }
      return unwrap(query.order("id"));
    },

    findOrderReportById(id) {
      return unwrap(client.from("orders_reports").select("*").eq("id", id).maybeSingle());
    },

    createOrderReport(report) {
      return unwrap(client.from("orders_reports").insert(report).select("*").single());
    },

    deleteOrderReport(id) {
      return unwrap(
        client.from("orders_reports").delete().eq("id", id).select("id").maybeSingle()
      ).then((row) => row !== null);
    },

    listProductReports(filters = {}) {
      let query = client.from("product_reports").select("*");
      if (filters.product_id !== undefined) {
        query = query.eq("product_id", filters.product_id);
      }
      if (filters.order_report_id !== undefined) {
        query = query.eq("order_report_id", filters.order_report_id);
      }
      return unwrap(query.order("id"));
    },

    findProductReportById(id) {
      return unwrap(client.from("product_reports").select("*").eq("id", id).maybeSingle());
    },

    createProductReport(report) {
      return unwrap(client.from("product_reports").insert(report).select("*").single());
    },

    deleteProductReport(id) {
      return unwrap(
        client.from("product_reports").delete().eq("id", id).select("id").maybeSingle()
      ).then((row) => row !== null);
    }
  };
}

module.exports = { createReportsStore };
