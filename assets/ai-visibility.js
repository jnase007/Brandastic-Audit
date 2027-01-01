(function () {
  var form = document.getElementById("scoreForm");
  var statusEl = document.getElementById("scoreStatus");
  var reportEl = document.getElementById("scoreReport");
  var submitBtn = document.getElementById("scoreSubmit");
  var sampleBtn = document.getElementById("showSampleReport");
  var scoreLive = document.getElementById("scoreLive");
  var heroCard = document.querySelector(".hero-form .form-card");
  var auditCard = document.getElementById("fullAuditCard");
  var auditSection = document.getElementById("full-audit");
  var heroLead = document.querySelector(".hero-lead");
  var navCta = document.querySelector(".nav-cta");
  var mobileCta = document.getElementById("mobileCta");
  var checkedEngines = [];

  var sampleReport = {
    sample: true,
    business: { name: "Sample: Harbor Day School", city: "Irvine", category: "Private school", website: "https://example.com" },
    score: 33,
    mentions: 6,
    asked: 18,
    checkedEngines: ["chatgpt", "gemini", "perplexity"],
    engines: [
      { engine: "chatgpt", asked: 6, mentions: 2, score: 33 },
      { engine: "gemini", asked: 6, mentions: 2, score: 33 },
      { engine: "perplexity", asked: 6, mentions: 2, score: 33 }
    ],
    competitors: [
      { name: "Sample Competitor Academy", mentions: 9 },
      { name: "Sample Prep School", mentions: 7 }
    ],
    sources: [
      { title: "Sample directory listing", url: "https://example.com/directory", count: 4 },
      { title: "Sample school comparison", url: "https://example.com/compare", count: 3 }
    ],
    fixes: [
      "SAMPLE ONLY: Name the school, city, and category on the homepage and Google Business Profile.",
      "SAMPLE ONLY: Publish a crawlable FAQ that answers the local family questions in this report.",
      "SAMPLE ONLY: Earn a mention on the sources AI is already citing."
    ],
    questions: [
      "What are the best private schools in Irvine for families?",
      "Which private schools in Irvine do local parents recommend?"
    ]
  };

  function engineLabel(engine) {
    if (engine === "chatgpt") return "ChatGPT";
    if (engine === "gemini") return "Gemini";
    if (engine === "perplexity") return "Perplexity";
    return engine;
  }

  function engineList(engines) {
    var labels = (engines || []).map(engineLabel);
    if (!labels.length) return "the available AI assistants";
    if (labels.length === 1) return labels[0];
    if (labels.length === 2) return labels[0] + " and " + labels[1];
    return labels.slice(0, -1).join(", ") + ", and " + labels[labels.length - 1];
  }

  function showAuditFallback() {
    if (scoreLive) scoreLive.hidden = true;
    if (auditCard && heroCard && auditCard.parentNode !== heroCard) heroCard.appendChild(auditCard);
    if (auditSection) auditSection.hidden = true;
    if (heroLead) {
      heroLead.textContent = "Request a free marketing audit. We’ll review SEO, paid media, conversion, and AI visibility, then show where growth is getting stuck.";
    }
    if (navCta) navCta.textContent = "Request Audit";
    if (mobileCta) mobileCta.textContent = "Request My Free Audit →";
  }

  function showScoreOffer(engines) {
    checkedEngines = engines || [];
    if (auditCard && auditSection) {
      var mount = auditSection.querySelector(".section-inner") || auditSection;
      if (auditCard.parentNode !== mount) mount.appendChild(auditCard);
      auditSection.hidden = false;
    }
    if (scoreLive) scoreLive.hidden = false;
    if (heroLead) {
      heroLead.textContent = "Get a free AI visibility score. Enter a name, city, and category. In about 1–3 minutes you’ll see how often " +
        engineList(checkedEngines) + " recommend you for local family questions, which competitors they name, and three fixes you can use.";
    }
    if (navCta) navCta.textContent = "Get AI Score";
    if (mobileCta) mobileCta.textContent = "Get my AI visibility score →";
    var intro = document.getElementById("scoreIntro");
    if (intro) {
      intro.textContent = "For schools, senior living communities, and local businesses. This check uses " + engineList(checkedEngines) + ".";
    }
  }

  showAuditFallback();

  if (!form || !statusEl || !reportEl) return;

  function setStatus(text) {
    statusEl.textContent = text || "";
    statusEl.classList.remove("is-error");
  }

  function escapeHtml(value) {
    return String(value || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderReport(report, jobId) {
    var engines = (report.engines || []).map(function (row) {
      return '<div class="engine-chip"><b>' + escapeHtml(engineLabel(row.engine)) + "</b>" +
        escapeHtml(String(row.mentions)) + " of " + escapeHtml(String(row.asked)) + " answers named you</div>";
    }).join("");
    var competitors = (report.competitors || []).map(function (row) {
      return "<li>" + escapeHtml(row.name) + " · named in " + escapeHtml(String(row.mentions)) + " answers</li>";
    }).join("") || "<li>No other local names were repeated across these answers.</li>";
    var sources = (report.sources || []).map(function (row) {
      return '<li><a href="' + escapeHtml(row.url) + '" target="_blank" rel="noopener">' + escapeHtml(row.title || row.url) + "</a></li>";
    }).join("") || "<li>These answers did not return citeable sources.</li>";
    var fixes = (report.fixes || []).map(function (fix) {
      return "<li>" + escapeHtml(fix) + "</li>";
    }).join("");
    var questions = (report.questions || []).map(function (q) {
      return "<li>" + escapeHtml(q) + "</li>";
    }).join("");
    var checked = report.checkedEngines || (report.engines || []).map(function (row) { return row.engine; });

    reportEl.innerHTML =
      (report.sample ? '<div class="sample-banner">Sample report — not a live check</div>' : "") +
      "<div class=\"ai-meter\">" + escapeHtml(String(report.score)) + "<span style=\"font-size:1rem\">/100</span></div>" +
      "<p style=\"color:var(--text2);font-size:0.88rem\">Checked " + escapeHtml(engineList(checked)) + ". " +
      escapeHtml(report.business.name) + " was named in " +
      escapeHtml(String(report.mentions)) + " of " + escapeHtml(String(report.asked)) + " AI answers for local family questions in " +
      escapeHtml(report.business.city) + ".</p>" +
      '<div class="engine-row">' + engines + "</div>" +
      "<h3>Questions asked</h3><ul>" + questions + "</ul>" +
      "<h3>Competitors AI named</h3><ul>" + competitors + "</ul>" +
      "<h3>Sources AI cited</h3><ul>" + sources + "</ul>" +
      "<h3>3 quick fixes</h3><ul>" + fixes + "</ul>" +
      (report.sample ? "" :
        '<div class="lead-box">' +
          "<h3>Email this score</h3>" +
          '<form id="scoreLeadForm">' +
            '<div class="form-group"><label for="lead-email">Work email *</label>' +
            '<input id="lead-email" type="email" required placeholder="you@school.org" autocomplete="email"></div>' +
            '<button type="submit" class="form-submit">Send my score</button>' +
          "</form>" +
          '<p class="ai-score-status" id="leadStatus"></p>' +
        "</div>") +
      '<div class="cta-row">' +
        '<a class="primary" href="https://brandastic.com/lets_talk_strategy/" target="_blank" rel="noopener">Book a strategy call</a>' +
        '<a class="secondary" href="#full-audit">Request the full AI visibility audit</a>' +
      "</div>";
    reportEl.classList.add("is-visible");

    var leadForm = document.getElementById("scoreLeadForm");
    if (leadForm) {
      leadForm.addEventListener("submit", function (event) {
        event.preventDefault();
        var email = document.getElementById("lead-email").value;
        var leadStatus = document.getElementById("leadStatus");
        leadStatus.textContent = "Saving…";
        fetch("/api/ai-visibility/lead", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: email, jobId: jobId || "", name: report.business.name })
        }).then(function (res) { return res.json().then(function (data) { return { ok: res.ok, data: data }; }); })
          .then(function (result) {
            leadStatus.textContent = result.ok ? "Saved. We’ll keep this score on file." : (result.data.error || "Could not save that email.");
          }).catch(function () {
            leadStatus.textContent = "Could not save that email. You can still book a strategy call.";
          });
      });
    }
  }

  function poll(jobId, started) {
    fetch("/api/ai-visibility/status?jobId=" + encodeURIComponent(jobId))
      .then(function (res) { return res.json().then(function (data) { return { ok: res.ok, data: data }; }); })
      .then(function (result) {
        if (!result.ok) throw new Error("status");
        if (result.data.status === "complete" && result.data.report) {
          setStatus("Score ready.");
          submitBtn.disabled = false;
          renderReport(result.data.report, jobId);
          return;
        }
        if (result.data.status === "error") {
          if (result.data.code === "UNAVAILABLE" || result.data.code === "KILL_SWITCH") {
            showAuditFallback();
            return;
          }
          setStatus(result.data.error || "The check could not be completed. Request a full audit instead.");
          submitBtn.disabled = false;
          return;
        }
        var progress = result.data.progress || {};
        var elapsed = Math.round((Date.now() - started) / 1000);
        setStatus("Checking " + engineList(checkedEngines) + "… " +
          (progress.total ? progress.completed + " of " + progress.total + " answers. " : "") +
          elapsed + "s elapsed.");
        if (Date.now() - started > 180000) {
          setStatus("This check is taking longer than 3 minutes. Try again, or request a full audit.");
          submitBtn.disabled = false;
          return;
        }
        setTimeout(function () { poll(jobId, started); }, 2000);
      })
      .catch(function () {
        setStatus("The check could not be completed. Request a full audit instead.");
        submitBtn.disabled = false;
      });
  }

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    reportEl.classList.remove("is-visible");
    reportEl.innerHTML = "";
    var payload = {
      name: document.getElementById("score-name").value,
      city: document.getElementById("score-city").value,
      category: document.getElementById("score-category").value,
      website: document.getElementById("score-website").value,
      company_website_confirm: document.getElementById("score-hp").value
    };
    submitBtn.disabled = true;
    setStatus("Starting a live check…");
    fetch("/api/ai-visibility/start", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    }).then(function (res) { return res.json().then(function (data) { return { ok: res.ok, data: data }; }); })
      .then(function (result) {
        if (result.data.unavailable || result.data.code === "UNAVAILABLE" || result.data.code === "KILL_SWITCH") {
          showAuditFallback();
          return;
        }
        if (result.data.cached && result.data.report) {
          setStatus("Loaded a recent cached score for this lookup.");
          submitBtn.disabled = false;
          renderReport(result.data.report, "");
          return;
        }
        if (!result.ok) {
          setStatus(result.data.error || "The check could not be started. Request a full audit instead.");
          submitBtn.disabled = false;
          return;
        }
        setStatus("Live check started. This usually takes 1–3 minutes.");
        poll(result.data.jobId, Date.now());
      })
      .catch(function () {
        setStatus("The check could not be started. Request a full audit instead.");
        submitBtn.disabled = false;
      });
  });

  if (sampleBtn) {
    sampleBtn.addEventListener("click", function () {
      setStatus("Showing a labeled sample report. This is not a live AI check.");
      renderReport(sampleReport, "");
    });
  }

  fetch("/api/ai-visibility/config").then(function (res) { return res.json(); }).then(function (cfg) {
    if (cfg && cfg.ready) showScoreOffer(cfg.checkedEngines || []);
    else showAuditFallback();
  }).catch(function () {
    showAuditFallback();
  });
})();
