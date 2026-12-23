/* =========================================================
   北大附中人工智能社团 · 公共脚本
   负责：导航 / 页脚注入、列表渲染、筛选搜索、弹窗、表单
   ========================================================= */
(function () {
  "use strict";

  document.documentElement.classList.add("js");

  var DATA = window.AI_CLUB || {};
  var page = document.body.getAttribute("data-page") || "home";

  // 在静态站点和本地预览中共用同一份内容格式。
  if (window.CLUB_CONTENT) {
    var content = window.CLUB_CONTENT;
    var today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
    DATA.news = content.news.slice().sort(function (a, b) { return b.date.localeCompare(a.date); });
    DATA.projects = content.projects;
    DATA.activities = { upcoming: [], past: [] };
    content.activities.forEach(function (item) {
      var ended = item.date < today || item.status === "已结束";
      DATA.activities[ended ? "past" : "upcoming"].push(item);
    });
    DATA.activities.upcoming.sort(function (a, b) { return a.date.localeCompare(b.date); });
    DATA.activities.past.sort(function (a, b) { return b.date.localeCompare(a.date); });
    var liveCount = DATA.projects.filter(function (p) { return p.status === "已上线"; }).length;
    var activeCount = DATA.projects.filter(function (p) { return p.status === "进行中"; }).length;
    DATA.stats[2].value = String(liveCount).padStart(2, "0");
    DATA.stats[3].value = String(activeCount).padStart(2, "0");
    var summary = document.getElementById("project-summary");
    if (summary) summary.textContent = liveCount + " 个项目已上线，" + activeCount + " 个正在推进。";
  }

  var NAV = [
    { href: "index.html", label: "首页", key: "home" },
    { href: "about.html", label: "关于", key: "about" },
    { href: "news.html", label: "动态", key: "news" },
    { href: "works.html", label: "活动与项目", key: "projects" },
    { href: "join.html", label: "招新", key: "join" }
  ];

  var ICONS = {
    users: '<circle cx="9" cy="8" r="4"/><path d="M2 21v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2M16 4a4 4 0 0 1 0 8m2 2a5 5 0 0 1 4 5v2"/>',
    cycle: '<path d="M3 11a9 9 0 0 1 15-6l3 3m0-6v6h-6M21 13a9 9 0 0 1-15 6l-3-3m0 6v-6h6"/>',
    cube: '<path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10M7.5 4.5l9 5"/>',
    lab: '<path d="M8 3h8m-6 0v7l-7 9q-1 2 2 2h14q3 0 2-2l-7-9V3M7 14h10"/>',
    model:
      '<circle cx="12" cy="5" r="2.2"/><circle cx="5" cy="18" r="2.2"/><circle cx="19" cy="18" r="2.2"/><path d="M12 7.4v4.2M10.4 12.6 6.6 16M13.6 12.6l3.8 3.4"/>',
    code: '<path d="m8 6-6 6 6 6M16 6l6 6-6 6"/>',
    trophy:
      '<path d="M8 4h8v5a4 4 0 0 1-8 0V4Z"/><path d="M8 5H5v2a3 3 0 0 0 3 3M16 5h3v2a3 3 0 0 1-3 3M12 13v4M9 20h6"/>',
    share:
      '<circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="6" r="2.6"/><circle cx="18" cy="18" r="2.6"/><path d="m8.4 10.8 7.2-3.6M8.4 13.2l7.2 3.6"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>'
  };

  function svg(name, cls) {
    return (
      '<svg class="' + (cls || "") + '" viewBox="0 0 24 24" aria-hidden="true">' +
      (ICONS[name] || "") +
      "</svg>"
    );
  }

  function esc(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function fmtDate(iso) {
    return String(iso || "").replace(/-/g, ".");
  }

  /* ---------------- 报名表投递 ---------------- */
  function signupFields(payload) {
    return {
      "姓名": payload.name,
      "年级班级": payload.grade,
      "联系方式": payload.contact,
      "意向项目组": payload.dept,
      "相关经历": payload.experience || "（未填写）",
      "想解决的问题": payload.motivation || "（未填写）",
      "提交时间": new Date().toLocaleString("zh-CN", { hour12: false })
    };
  }

  function postJSON(url, body, extraHeaders) {
    var headers = { "Content-Type": "application/json", Accept: "application/json" };
    if (extraHeaders) {
      Object.keys(extraHeaders).forEach(function (k) {
        headers[k] = extraHeaders[k];
      });
    }
    return fetch(url, {
      method: "POST",
      headers: headers,
      body: JSON.stringify(body)
    }).then(function (res) {
      return res
        .json()
        .catch(function () {
          return {};
        })
        .then(function (data) {
          var failed =
            !res.ok ||
            (data && data.success === false) ||
            (data && data.errcode && data.errcode !== 0);
          if (failed) {
            throw new Error(
              (data && (data.message || data.error || data.errmsg)) || "HTTP " + res.status
            );
          }
          return data;
        });
    });
  }

  function deliverSignup(payload, cfg, provider) {
    var fields = signupFields(payload);
    var subject = cfg.subject || "社团官网报名";

    if (provider === "formsubmit") {
      if (!cfg.email) return Promise.reject(new Error("还没有配置收件邮箱"));
      var body = {};
      Object.keys(fields).forEach(function (k) {
        body[k] = fields[k];
      });
      body._subject = subject;
      body._template = "table";
      body._captcha = "false";
      return postJSON("https://formsubmit.co/ajax/" + encodeURIComponent(cfg.email), body);
    }

    if (provider === "formspree") {
      if (!cfg.endpoint) return Promise.reject(new Error("还没有配置 Formspree 地址"));
      return postJSON(cfg.endpoint, fields);
    }

    if (provider === "web3forms") {
      if (!cfg.accessKey) return Promise.reject(new Error("还没有配置 Web3Forms access key"));
      var w3 = { access_key: cfg.accessKey, subject: subject, from_name: "社团官网" };
      Object.keys(fields).forEach(function (k) {
        w3[k] = fields[k];
      });
      return postJSON("https://api.web3forms.com/submit", w3);
    }

    if (provider === "webhook" || provider === "wecom") {
      if (!cfg.endpoint) return Promise.reject(new Error("还没有配置企业微信中转地址"));
      var text =
        "【招新报名】\n" +
        Object.keys(fields)
          .map(function (k) {
            return k + "：" + fields[k];
          })
          .join("\n");
      var headers = {};
      if (cfg.token) headers["X-Site-Token"] = cfg.token;
      return postJSON(cfg.endpoint, { msgtype: "text", text: { content: text } }, headers);
    }

    return Promise.reject(new Error("未知的提交方式：" + provider));
  }

  /* ---------------- 顶部导航 ---------------- */
  function renderHeader() {
    var host = document.getElementById("site-header");
    if (!host) return;

    var links = NAV.map(function (item) {
      var current = item.key === page ? ' aria-current="page"' : "";
      return '<a href="' + item.href + '"' + current + ">" + item.label + "</a>";
    }).join("");

    host.innerHTML =
      '<a class="skip-link" href="#main">跳到主要内容</a>' +
      '<header class="site-header">' +
      '<div class="header-inner">' +
      '<a class="brand" href="index.html" aria-label="' + esc(DATA.meta.name) + ' 首页">' +
      '<span class="brand-mark"><img src="assets/img/logo-mark.svg" alt=""></span>' +
      '<span class="brand-text"><strong>' + esc(DATA.meta.name) + "</strong>" +
      "<small>" + esc(DATA.meta.en) + "</small></span>" +
      "</a>" +
      '<nav class="nav" id="primary-nav" aria-label="主导航">' + links + "</nav>" +
      '<div class="header-actions">' +
      '<button class="theme-toggle" type="button" aria-label="切换亮暗模式">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="moon" d="M21 13a9 9 0 0 1-10-10A9.1 9.1 0 1 0 21 13Z"/>' +
      '<g class="sun"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/></g></svg></button>' +
      '<a class="btn btn-sm btn-primary" href="join.html#details">了解招新 <span aria-hidden="true">↗</span></a>' +
      '<button class="nav-toggle" type="button" aria-label="打开菜单" aria-expanded="false" aria-controls="primary-nav"><span></span></button>' +
      "</div>" +
      "</div>" +
      "</header>";

    var toggle = host.querySelector(".nav-toggle");
    var nav = host.querySelector(".nav");
    if (!toggle || !nav) return;

    toggle.addEventListener("click", function () {
      var open = nav.classList.toggle("open");
      toggle.setAttribute("aria-expanded", String(open));
      toggle.setAttribute("aria-label", open ? "关闭菜单" : "打开菜单");
    });

    nav.addEventListener("click", function (e) {
      if (e.target.closest("a")) {
        nav.classList.remove("open");
        toggle.setAttribute("aria-expanded", "false");
        toggle.setAttribute("aria-label", "打开菜单");
      }
    });

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && nav.classList.contains("open")) {
        nav.classList.remove("open");
        toggle.setAttribute("aria-expanded", "false");
        toggle.setAttribute("aria-label", "打开菜单");
        toggle.focus();
      }
    });
  }

  /* ---------------- 页脚 ---------------- */
  function renderFooter() {
    var host = document.getElementById("site-footer");
    if (!host) return;

    var year = new Date().getFullYear();

    host.innerHTML =
      '<footer class="site-footer">' +
      '<div class="container">' +
      '<div class="footer-grid">' +
      '<div class="footer-brand">' +
      '<a class="brand" href="index.html"><span class="brand-mark"><img src="assets/img/logo-mark.svg" alt=""></span>' +
      '<span class="brand-text"><strong>' + esc(DATA.meta.name) + "</strong><small>" + esc(DATA.meta.en) + "</small></span></a>" +
      "<p>" + esc(DATA.meta.slogan) + "。一个由学生自己运营的人工智能社团，欢迎所有好奇的人。</p>" +
      "</div>" +
      '<div class="footer-col"><h4>浏览</h4><ul>' +
      '<li><a href="about.html">关于我们</a></li>' +
      '<li><a href="news.html">新闻动态</a></li>' +
      '<li><a href="works.html">活动与项目</a></li>' +
      "</ul></div>" +
      '<div class="footer-col"><h4>参与</h4><ul>' +
      '<li><a href="join.html">加入社团</a></li>' +
      '<li><a href="works.html#activities">活动安排</a></li>' +
      '<li><a href="join.html#faq">常见问题</a></li>' +
      '<li><a href="join.html#contact">合作与外联</a></li>' +
      "</ul></div>" +
      '<div class="footer-col"><h4>联系</h4><ul>' +
      (DATA.meta.email ? "<li>" + esc(DATA.meta.email) + "</li>" : "") +
      "<li>" + esc(DATA.meta.wechat) + "</li>" +
      "<li>" + esc(DATA.meta.location) + "</li>" +
      "</ul></div>" +
      "</div>" +
      '<div class="footer-bottom"><span>© ' + year + " " + esc(DATA.meta.name) + "</span>" +
      '<span>北京时间 <b id="bj-clock">--:--</b></span>' +
      "<span>本站为示例站点，内容请以社团正式通知为准</span></div>" +
      "</div>" +
      "</footer>";
  }

  function activityInfo(a) {
    var info = [a.time, a.location].filter(Boolean).join(" · ");
    return info ? '<p class="event-info">' + esc(info) + '</p>' : "";
  }

  function projectLink(p) {
    if (!p.url || !/^https?:\/\//i.test(p.url)) return "";
    return '<a class="link-arrow project-link" href="' + esc(p.url) +
      '" target="_blank" rel="noopener noreferrer">访问项目 ↗</a>';
  }

  /* ---------------- 首页 ---------------- */
  function renderHome() {
    var statHost = document.getElementById("home-stats");
    if (statHost && DATA.stats) {
      statHost.innerHTML = DATA.stats
        .map(function (s, i) {
          var cn = /[^\x00-\x7F]/.test(s.value) ? " stat-cn" : "";
          return (
            '<div class="stat">' + svg(["users","cycle","cube","lab"][i], "stat-icon") + '<strong class="' + cn.trim() + '">' + esc(s.value) + "</strong><span>" + esc(s.label) + "</span></div>"
          );
        })
        .join("");
    }

    var featHost = document.getElementById("home-features");
    if (featHost && DATA.features) {
      featHost.innerHTML = DATA.features
        .map(function (f, i) {
          return (
            '<article class="card reveal"><span class="card-num">0' + (i + 1) + "</span>" +
            '<div class="icon-box">' + svg(f.icon) + "</div>" +
            "<h3>" + esc(f.title) + "</h3><p>" + esc(f.desc) + "</p></article>"
          );
        })
        .join("");
    }

    var newsHost = document.getElementById("home-news");
    if (newsHost && DATA.news) {
      newsHost.innerHTML = DATA.news
        .slice(0, 4)
        .map(function (n) {
          return (
            '<a class="news-item" href="news.html#' + esc(n.id) + '">' +
            '<div class="news-main"><h3>' + esc(n.title) + "</h3><p>" + esc(n.excerpt) + "</p></div>" +
            '<div class="news-side"><span class="tag tag-mint">' + esc(n.category) + "</span>" +
            '<span class="link-arrow">阅读 <span class="arrow">→</span></span></div>' +
            "</a>"
          );
        })
        .join("");
    }

    var actHost = document.getElementById("home-activities");
    if (actHost && DATA.activities) {
      actHost.innerHTML = DATA.activities.upcoming
        .map(function (a) {
          var d = a.date.split("-");
          return (
            '<a class="activity" href="works.html#activities">' +
            '<div class="activity-date"><strong>' + d[2] + "</strong><span>" + d[0] + "." + d[1] + "</span></div>" +
            '<div class="activity-main"><h3>' + esc(a.title) + "</h3>" + activityInfo(a) + "<p>" + esc(a.desc) + "</p>" +
            '<div class="activity-tags">' +
            a.tags.map(function (t) { return '<span class="tag">' + esc(t) + "</span>"; }).join("") +
            "</div></div>" +
            '<div class="activity-side"><span class="status status-live">' + esc(a.status) + "</span>" +
            '<span class="link-arrow">详情 ' + svg("arrow", "arrow") + "</span></div>" +
            "</a>"
          );
        })
        .join("");
    }
  }

  /* ---------------- 动态页 ---------------- */
  function renderNewsPage() {
    var host = document.getElementById("news-list");
    if (!host || !DATA.news) return;

    host.innerHTML = DATA.news
      .map(function (n) {
        return (
          '<a class="news-card reveal" href="#' + esc(n.id) + '" data-news="' + esc(n.id) + '">' +
          '<span class="news-card-top"><span class="tag tag-mint">' + esc(n.category) + "</span><time>" + fmtDate(n.date) + "</time></span>" +
          "<h3>" + esc(n.title) + "</h3>" +
          "<p>" + esc(n.excerpt) + "</p>" +
          '<span class="news-card-foot"><span>阅读全文</span><span class="arrow">→</span></span>' +
          "</a>"
        );
      })
      .join("");

    var dialog = document.getElementById("news-dialog");
    if (!dialog) return;

    function openNews(id) {
      var item = DATA.news.filter(function (n) { return n.id === id; })[0];
      if (!item) return;
      dialog.querySelector("[data-modal-cat]").textContent = item.category + " · " + fmtDate(item.date);
      dialog.querySelector("[data-modal-title]").textContent = item.title;
      dialog.querySelector("[data-modal-body]").innerHTML = item.body
        .map(function (line) { return "<p>" + esc(line) + "</p>"; })
        .join("");
      if (typeof dialog.showModal === "function") dialog.showModal();
      try { history.replaceState(null, "", "#" + id); } catch (err) {}
    }

    host.addEventListener("click", function (e) {
      var card = e.target.closest("[data-news]");
      if (card) {
        e.preventDefault();
        openNews(card.getAttribute("data-news"));
      }
    });

    dialog.addEventListener("click", function (e) {
      if (e.target === dialog) dialog.close();
    });
    dialog.querySelectorAll("[data-close]").forEach(function (btn) {
      btn.addEventListener("click", function () { dialog.close(); });
    });
    dialog.addEventListener("close", function () {
      if (!dialog.open &&
          DATA.news.some(function (n) { return n.id === location.hash.slice(1); })) {
        history.replaceState(null, "", "#details");
      }
    });

    function syncArticle() {
      if (dialog.open) dialog.close();
      if (location.hash) openNews(location.hash.slice(1));
    }
    window.addEventListener("hashchange", syncArticle);
    syncArticle();
  }

  /* ---------------- 活动页 ---------------- */
  function renderActivities() {
    var up = document.getElementById("activity-upcoming");
    var past = document.getElementById("activity-past");
    if (!DATA.activities) return;

    if (up) {
      up.innerHTML = DATA.activities.upcoming
        .map(function (a) {
          var d = a.date.split("-");
          return (
            '<article class="activity reveal">' +
            '<div class="activity-date"><strong>' + d[2] + "</strong><span>" + d[0] + "." + d[1] + "</span></div>" +
            '<div class="activity-main"><h3>' + esc(a.title) + "</h3>" + activityInfo(a) + "<p>" + esc(a.desc) + "</p>" +
            '<div class="activity-tags">' +
            a.tags.map(function (t) { return '<span class="tag">' + esc(t) + "</span>"; }).join("") +
            "</div></div>" +
            '<div class="activity-side"><span class="status status-live">' + esc(a.status) + "</span>" +
            (a.status === "报名中"
              ? '<a class="btn btn-sm btn-primary" href="join.html#contact">咨询报名</a>'
              : '<a class="btn btn-sm btn-ghost" href="join.html#contact">咨询</a>') +
            "</div></article>"
          );
        })
        .join("");
    }

    if (past) {
      past.innerHTML = DATA.activities.past
        .map(function (a) {
          var d = a.date.split("-");
          return (
            '<article class="activity reveal">' +
            '<div class="activity-date"><strong>' + d[2] + "</strong><span>" + d[0] + "." + d[1] + "</span></div>" +
            '<div class="activity-main"><h3>' + esc(a.title) + "</h3>" + activityInfo(a) + "<p>" + esc(a.desc) + "</p>" +
            '<div class="activity-tags">' +
            a.tags.map(function (t) { return '<span class="tag">' + esc(t) + "</span>"; }).join("") +
            "</div></div>" +
            '<div class="activity-side"><span class="status">已结束</span></div></article>'
          );
        })
        .join("");
    }
  }

  /* ---------------- 项目页 ---------------- */
  function renderWorks() {
    var host = document.getElementById("project-grid");
    if (!host || !DATA.projects) return;

    var countEl = document.getElementById("works-count");
    if (countEl) countEl.textContent = DATA.projects.length;

    var chipsHost = document.getElementById("works-chips");
    var types = ["全部"].concat(
      DATA.projects.reduce(function (acc, p) {
        if (acc.indexOf(p.type) === -1) acc.push(p.type);
        return acc;
      }, [])
    );
    var current = "全部";

    function paint() {
      var list = DATA.projects.filter(function (p) {
        return current === "全部" || p.type === current;
      });
      host.innerHTML = list
        .map(function (p) {
          var cls =
            p.status === "已上线" || p.status === "已完成"
              ? "tag-mint"
              : p.status === "进行中"
              ? "tag-violet"
              : "tag-amber";
          return (
            '<article class="project reveal">' +
            '<div class="project-top"><span class="tag ' + cls + '">' + esc(p.status) + "</span>" +
            '<span class="tag">' + esc(p.type) + "</span></div>" +
            "<h3>" + esc(p.title) + "</h3><p>" + esc(p.desc) + "</p>" +
            '<div class="stack">' +
            p.stack.map(function (s) { return "<span>" + esc(s) + "</span>"; }).join("") +
            "</div>" + projectLink(p) + "</article>"
          );
        })
        .join("");
      initReveals();
    }

    if (chipsHost) {
      chipsHost.innerHTML = types
        .map(function (t) {
          return '<button class="chip" type="button" data-type="' + esc(t) + '" aria-pressed="' + (t === "全部") + '">' + esc(t) + "</button>";
        })
        .join("");

      chipsHost.addEventListener("click", function (e) {
        var btn = e.target.closest("[data-type]");
        if (!btn) return;
        current = btn.getAttribute("data-type");
        chipsHost.querySelectorAll(".chip").forEach(function (c) {
          c.setAttribute("aria-pressed", String(c === btn));
        });
        paint();
      });
    }

    paint();
  }

  /* ---------------- 组织页 ---------------- */
  function renderTeam() {
    var deptHost = document.getElementById("dept-grid");
    if (deptHost && DATA.departments) {
      deptHost.innerHTML = DATA.departments
        .map(function (d) {
          return (
            '<article class="dept reveal">' +
            "<h3>" + esc(d.name) + "</h3><span>" + esc(d.en) + "</span>" +
            "<p>" + esc(d.desc) + "</p><ul>" +
            d.duties.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") +
            "</ul><p class=\"muted\" style=\"font-size:13px;margin-top:16px\">适合：" + esc(d.fit) + "</p></article>"
          );
        })
        .join("");
    }

    var leadHost = document.getElementById("lead-grid");
    if (leadHost && DATA.leads) {
      leadHost.innerHTML = DATA.leads
        .map(function (p) {
          var initial = p.role.slice(0, 1);
          return (
            '<div class="person reveal">' +
            '<span class="avatar">' + esc(initial) + "</span>" +
            "<span><strong>" + esc(p.name) + "</strong><span>" + esc(p.role) + " · " + esc(p.note) + "</span></span>" +
            "</div>"
          );
        })
        .join("");
    }

    var orgRow = document.getElementById("org-row");
    if (orgRow && DATA.departments) {
      orgRow.innerHTML = DATA.departments
        .map(function (d) {
          return '<div class="org-node-sm"><strong>' + esc(d.name) + "</strong><span>" + esc(d.en) + "</span></div>";
        })
        .join("");
    }
  }

  /* ---------------- 招新页 ---------------- */
  function renderJoin() {
    var faqHost = document.getElementById("faq-list");
    if (faqHost && DATA.faq) {
      faqHost.innerHTML = DATA.faq
        .map(function (f) {
          return (
            '<details class="faq-item"><summary>' + esc(f.q) + "</summary><p>" + esc(f.a) + "</p></details>"
          );
        })
        .join("");
    }

    var form = document.getElementById("join-form");
    if (!form) return;

    var cfg = DATA.form || {};
    var provider = cfg.provider || "demo";
    var success = document.getElementById("form-success");
    var errorBox = document.getElementById("form-error");
    var consent = document.getElementById("consent-text");
    var note = document.getElementById("form-note");
    var submitBtn = form.querySelector('button[type="submit"]');
    var submitLabel = submitBtn ? submitBtn.textContent : "提交报名";

    if (provider !== "demo") {
      if (consent) {
        consent.textContent = "我已阅读并同意：报名信息仅用于本次招新联系，招新结束后删除。";
      }
      if (note) {
        note.textContent = "提交后会直接发送给社团，不再只保存在本机浏览器。";
      }
    }

    function setError(field, message) {
      field.classList.add("invalid");
      var box = field.querySelector(".error-msg");
      if (box) box.textContent = message;
    }

    function clearError(field) {
      field.classList.remove("invalid");
    }

    form.querySelectorAll("input, select, textarea").forEach(function (el) {
      el.addEventListener("input", function () {
        var f = el.closest(".field");
        if (f) clearError(f);
      });
    });

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var ok = true;
      var required = form.querySelectorAll("[required]");

      required.forEach(function (el) {
        var field = el.closest(".field") || el.closest(".checkbox");
        var valid = el.type === "checkbox" ? el.checked : el.value.trim() !== "";
        if (!valid) {
          ok = false;
          if (field) setError(field, el.type === "checkbox" ? "请先阅读并同意说明" : "这一项需要填写");
        }
      });

      if (!ok) {
        var firstBad = form.querySelector(".invalid");
        if (firstBad) firstBad.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }

      var payload = {
        name: form.elements["name"].value.trim(),
        grade: form.elements["grade"].value.trim(),
        contact: form.elements["contact"].value.trim(),
        dept: form.elements["dept"].value,
        experience: form.elements["experience"].value.trim(),
        motivation: form.elements["motivation"].value.trim(),
        at: new Date().toISOString()
      };

      function finish(isDemo) {
        form.style.display = "none";
        if (!success) return;
        var title = document.getElementById("success-title");
        var desc = document.getElementById("success-desc");
        if (!isDemo) {
          if (title) title.textContent = "已发送，谢谢你的认真。";
          if (desc) {
            desc.textContent =
              "我们已收到你的报名，会在 3 个工作日内通过你留下的联系方式回复。";
          }
        }
        success.classList.add("show");
        success.setAttribute("tabindex", "-1");
        success.focus();
      }

      /* 预览模式：只存本机，不联网 */
      if (provider === "demo") {
        try {
          var key = "ai-club-signups";
          var list = JSON.parse(localStorage.getItem(key) || "[]");
          list.push(payload);
          localStorage.setItem(key, JSON.stringify(list));
        } catch (err) {
          /* 隐私模式下 localStorage 可能不可用，不影响演示 */
        }
        finish(true);
        return;
      }

      if (errorBox) errorBox.classList.remove("show");
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "提交中…";
      }

      deliverSignup(payload, cfg, provider)
        .then(function () {
          finish(false);
        })
        .catch(function (err) {
          if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.textContent = submitLabel;
          }
          if (errorBox) {
            errorBox.textContent =
              "提交失败：" +
              (err && err.message ? err.message : "网络异常") +
              "。可以稍后重试，或到页面底部扫码加入企业微信群。";
            errorBox.classList.add("show");
            errorBox.scrollIntoView({ behavior: "smooth", block: "center" });
          }
        });
    });
  }

  /* ---------------- 招新群二维码 ---------------- */
  function renderCommunity() {
    var c = DATA.community || {};
    if (!c.groupQr) return;

    var html =
      '<div class="qr-card">' +
      '<img src="' + esc(c.groupQr) + '" alt="招新群二维码" loading="lazy">' +
      "<div><h3>" + esc(c.groupTitle || "扫码加入招新群") + "</h3>" +
      "<p>" + esc(c.groupNote || "") + "</p></div></div>";

    ["join-group", "contact-group"].forEach(function (id) {
      var host = document.getElementById(id);
      if (host) host.innerHTML = html;
    });
  }

  /* ---------------- 联系页 ---------------- */
  function renderContact() {
    var map = document.querySelectorAll("[data-meta]");
    map.forEach(function (el) {
      var key = el.getAttribute("data-meta");
      if (DATA.meta && DATA.meta[key]) el.textContent = DATA.meta[key];
    });
  }

  /* ---------------- 进场动画 ---------------- */
  var observer = null;

  function initReveals() {
    var items = document.querySelectorAll(".reveal:not(.is-visible)");
    if (!("IntersectionObserver" in window)) {
      items.forEach(function (el) { el.classList.add("is-visible"); });
      return;
    }
    if (!observer) {
      observer = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting) {
              entry.target.classList.add("is-visible");
              observer.unobserve(entry.target);
            }
          });
        },
        { rootMargin: "0px 0px -8% 0px", threshold: 0.08 }
      );
    }
    items.forEach(function (el, i) {
      el.style.transitionDelay = Math.min(i % 6, 5) * 60 + "ms";
      observer.observe(el);
    });
  }

  /* ---------------- 北京时间 / 社课状态 ---------------- */
  var CLASS_NAMES = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
  var CLASS_DAYS = { 1: true, 3: true }; // 周一、周三
  var CLASS_START_MIN = 17 * 60 + 10;    // 17:10
  var CLASS_END_MIN = 18 * 60 + 30;      // 18:30
  var BJ_OFFSET = 8 * 60 * 60 * 1000;    // 北京时间固定 UTC+8

  /** 返回一个「UTC 字段等于北京时间」的 Date，避免受访问者时区影响 */
  function bjNow() {
    var override = window.__AI_CLUB_TEST_NOW__;
    var ts = typeof override === "number" ? override : Date.now();
    return new Date(ts + BJ_OFFSET);
  }

  function pad2(n) {
    return n < 10 ? "0" + n : String(n);
  }

  function bjTimeText(ms) {
    var d = new Date(ms);
    return pad2(d.getUTCHours()) + ":" + pad2(d.getUTCMinutes());
  }

  function bjClockText() {
    var d = bjNow();
    return pad2(d.getUTCHours()) + ":" + pad2(d.getUTCMinutes());
  }

  /** 判断当前是否在社课中，或算出下一次社课 */
  function classState() {
    var d = bjNow();
    var now = d.getTime();
    var dayStart = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());

    for (var i = 0; i < 8; i++) {
      var start = dayStart + i * 86400000 + CLASS_START_MIN * 60000;
      var end = dayStart + i * 86400000 + CLASS_END_MIN * 60000;
      var weekday = new Date(start).getUTCDay();
      if (!CLASS_DAYS[weekday]) continue;

      if (now >= start && now < end) {
        return { state: "live", start: start, end: end };
      }
      if (start > now) {
        return { state: i === 0 ? "today" : "next", start: start, end: end };
      }
    }
    return null;
  }

  function classStatusLabel(res) {
    if (!res) return "每周一、周三 17:10 社课";

    if (res.state === "live") {
      return "社课进行中 · " + bjTimeText(res.end) + " 结束";
    }

    var start = new Date(res.start);
    var hm = bjTimeText(res.start);
    var today = bjNow();
    var d0 = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
    var d1 = Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate());
    var days = Math.round((d1 - d0) / 86400000);

    if (res.state === "today") {
      var mins = Math.max(1, Math.ceil((res.start - today.getTime()) / 60000));
      var rel;
      if (mins < 60) {
        rel = mins + " 分钟";
      } else {
        var h = Math.floor(mins / 60);
        var m = mins % 60;
        rel = h + " 小时" + (m ? " " + m + " 分" : "");
      }
      return "今天 " + hm + " 社课 · 还有 " + rel;
    }

    if (days === 1) return "明天 " + hm + " 社课";

    return "下次社课 · " + CLASS_NAMES[start.getUTCDay()] + " " + hm;
  }

  function updateClassStatus() {
    var box = document.getElementById("class-status");
    var text = document.getElementById("class-status-text");
    if (!box || !text) return;

    var res = classState();
    box.classList.toggle("is-live", !!res && res.state === "live");
    text.textContent = classStatusLabel(res);
  }

  function updateBjClock() {
    var el = document.getElementById("bj-clock");
    if (el) el.textContent = bjClockText();
  }

  function startTimeSync() {
    updateClassStatus();
    updateBjClock();
    window.setInterval(function () {
      updateClassStatus();
      updateBjClock();
    }, 1000);
    document.addEventListener("visibilitychange", function () {
      if (!document.hidden) {
        updateClassStatus();
        updateBjClock();
      }
    });
  }

  // 封面与详情互换时，浏览器第一次定位的锚点可能仍被隐藏。
  function focusSection() {
    var target = document.getElementById(location.hash.slice(1) || "main");
    if (!target || !document.querySelector(".cover")) return;
    target.setAttribute("tabindex", "-1");
    target.focus({ preventScroll: true });
    target.scrollIntoView({ behavior: "instant" });
  }
  window.addEventListener("hashchange", focusSection);

  /* ---------------- 启动 ---------------- */
  function boot() {
    try {
      renderHeader();
      renderFooter();
      renderHome();
      renderNewsPage();
      renderActivities();
      renderWorks();
      var emptyMessages = {
        "home-news": "暂无动态", "news-list": "暂无动态",
        "home-activities": "近期暂无活动安排", "activity-upcoming": "近期暂无活动安排",
        "activity-past": "暂无往期活动", "project-grid": "暂无项目"
      };
      Object.keys(emptyMessages).forEach(function (id) {
        var host = document.getElementById(id);
        if (host && !host.children.length) host.innerHTML = '<p class="muted">' + emptyMessages[id] + '</p>';
      });
      renderJoin();
      renderCommunity();
      renderContact();
      startTimeSync();
    } finally {
      /* 即使某个模块出错，也保证内容不会停留在透明状态 */
      initReveals();
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
