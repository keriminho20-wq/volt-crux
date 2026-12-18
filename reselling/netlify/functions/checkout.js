const CATALOG = {
  "af1-white": { name: "Nike Air Force 1 — White", priceCents: 3899, sizes: [39, 40, 41, 42, 43, 44, 45] },
  "af1-black": { name: "Nike Air Force 1 — Black", priceCents: 3899, sizes: [39, 40, 41, 42, 43, 44, 45] },
  "asics-nyc": { name: "ASICS GEL-NYC", priceCents: 4499, sizes: [39, 40, 41, 42, 43, 44, 45] },
  "p6000":     { name: "Nike P-6000", priceCents: 4499, sizes: [44.5] },
  "tn":        { name: "Nike Air Max Plus (TN)", priceCents: 3899, sizes: [44.5] }
};

exports.handler = async function (event) {
  if (event.httpMethod !== "POST") {
    return {
      statusCode: 405,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ error: "Method not allowed" })
    };
  }

  try {
    const body = JSON.parse(event.body || "{}");
    const items = body.items || [];

    if (!Array.isArray(items) || items.length === 0) {
      return {
        statusCode: 400,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ error: "Cart is empty" })
      };
    }

    const params = new URLSearchParams();
    const origin = event.headers.origin || `https://${event.headers.host}`;
    params.append("mode", "payment");
    params.append("success_url", `${origin}/?success=true`);
    params.append("cancel_url", `${origin}/?canceled=true`);

    const countries = ["DE", "AT", "CH", "NL", "BE", "FR", "IT", "ES", "PL"];
    countries.forEach((c, i) => params.append(`shipping_address_collection[allowed_countries][${i}]`, c));

    params.append("shipping_options[0][shipping_rate_data][type]", "fixed_amount");
    params.append("shipping_options[0][shipping_rate_data][fixed_amount][amount]", "599");
    params.append("shipping_options[0][shipping_rate_data][fixed_amount][currency]", "eur");
    params.append("shipping_options[0][shipping_rate_data][display_name]", "DHL Tracked Shipping (24h Dispatch)");

    items.forEach((item, i) => {
      const product = CATALOG[item.id];
      const qty = parseInt(item.qty, 10);
      const size = Number(item.size);
      if (!product || !product.sizes.includes(size) || qty < 1 || qty > 20) {
        throw new Error("Invalid cart item");
      }
      params.append(`line_items[${i}][price_data][currency]`, "eur");
      params.append(`line_items[${i}][price_data][product_data][name]`, `${product.name} (${item.color}, EU ${size})`);
      params.append(`line_items[${i}][price_data][unit_amount]`, String(product.priceCents));
      params.append(`line_items[${i}][quantity]`, String(qty));
    });

    const stripeRes = await fetch("https://api.stripe.com/v1/checkout/sessions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}`,
        "Content-Type": "application/x-www-form-urlencoded"
      },
      body: params.toString()
    });

    const data = await stripeRes.json();
    if (!stripeRes.ok) {
      return {
        statusCode: 400,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ error: data.error?.message || "Stripe error" })
      };
    }

    return {
      statusCode: 200,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: data.url })
    };
  } catch (err) {
    return {
      statusCode: 400,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ error: err.message })
    };
  }
};