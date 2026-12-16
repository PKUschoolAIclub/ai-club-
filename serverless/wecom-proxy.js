/**
 * 企业微信群机器人中转（Cloudflare Worker）
 * ---------------------------------------------------------
 * 为什么需要它：
 *   企业微信 Webhook（qyapi.weixin.qq.com）不返回 CORS 响应头，
 *   浏览器里的 fetch 会被跨域拦截，所以官网不能直接 POST 给它。
 *   这个 Worker 在中间转发一次，并补上 CORS 头。
 *
 * 部署后只需要在 data.js 里填：
 *   form.provider = "wecom"
 *   form.endpoint = "https://你的-worker.workers.dev"
 *   form.token    = "和下面 SITE_TOKEN 相同的口令（可选）"
 *
 * 环境变量（Worker 设置 → 变量）：
 *   WECOM_WEBHOOK   必填，群机器人地址：
 *                   https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=xxxx
 *   ALLOWED_ORIGIN  选填，允许的站点来源，如 https://ai-club.example.com
 *                   不填则为 "*"（任何人都能调用，建议填上）
 *   SITE_TOKEN      选填，和前端 form.token 一致；设置后会校验请求头
 */

function corsHeaders(origin) {
  return {
    "Access-Control-Allow-Origin": origin || "*",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, X-Site-Token",
    "Access-Control-Max-Age": "86400"
  };
}

function json(data, status, origin) {
  return new Response(JSON.stringify(data), {
    status: status || 200,
    headers: Object.assign(
      { "Content-Type": "application/json; charset=utf-8" },
      corsHeaders(origin)
    )
  });
}

/** 把扁平表单字段拼成一段文本，兼容 { msgtype, text } 结构 */
function toText(body) {
  if (body && body.msgtype === "text" && body.text && body.text.content) {
    return String(body.text.content);
  }
  return Object.keys(body || {})
    .filter(function (k) {
      return k.charAt(0) !== "_";
    })
    .map(function (k) {
      return k + "：" + body[k];
    })
    .join("\n");
}

export default {
  async fetch(request, env) {
    var allowed = env.ALLOWED_ORIGIN || "*";
    var origin = request.headers.get("Origin") || "";

    // 预检
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(allowed) });
    }

    if (request.method !== "POST") {
      return json({ error: "只接受 POST" }, 405, allowed);
    }

    // 来源校验：浏览器请求会带 Origin；非浏览器请求靠 token
    if (allowed !== "*" && origin && origin !== allowed) {
      return json({ error: "来源不被允许" }, 403, allowed);
    }

    // 口令校验（可选）
    if (env.SITE_TOKEN) {
      var token = request.headers.get("X-Site-Token") || "";
      if (token !== env.SITE_TOKEN) {
        return json({ error: "口令不正确" }, 401, allowed);
      }
    }

    if (!env.WECOM_WEBHOOK) {
      return json({ error: "服务端未配置 WECOM_WEBHOOK" }, 500, allowed);
    }

    var body;
    try {
      body = await request.json();
    } catch (err) {
      return json({ error: "请求不是合法 JSON" }, 400, allowed);
    }

    var text = toText(body).slice(0, 1800);
    if (!text) {
      return json({ error: "内容为空" }, 400, allowed);
    }

    var upstream = await fetch(env.WECOM_WEBHOOK, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ msgtype: "text", text: { content: text } })
    });

    var result = await upstream.json().catch(function () {
      return {};
    });

    if (result.errcode !== 0) {
      return json(
        { error: result.errmsg || "企业微信返回错误", errcode: result.errcode },
        502,
        allowed
      );
    }

    return json({ ok: true }, 200, allowed);
  }
};
