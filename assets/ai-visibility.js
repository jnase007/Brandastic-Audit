(function () {
  var form = document.getElementById("scoreForm");
  var statusEl = document.getElementById("scoreStatus");
  var reportEl = document.getElementById("scoreReport");
  var submitBtn = document.getElementById("scoreSubmit");
  var sampleBtn = document.getElementById("showSampleReport");
  if (!form || !statusEl || !reportEl) return;

  var sampleReport = {
    sample: true,
    business: { name: "Sample: Harbor Day School", city: "Irvine", category: "Private school", website: "https://example.com" },
    score: 33,
    mentions: 6,
    asked: 18,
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

  function setStatus(text, isError) {
    statusEl.textContent = text;
    statusEl.classList.toggle("is-error", Boolean(isError));
  }

  function escapeHtml(value) {
    return String(value || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function engineLabel(engine) {
    if (engine === "chatgpt") return "ChatGPT";
    if (engine === "gemini") return "Gemini";
    if (engine === "perplexity") return "Perplexity";
    return engine;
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

    reportEl.innerHTML =
      (report.sample ? '<div class="sample-banner">Sample report — not a live check</div>' : "") +
      "<div class=\"ai-meter\">" + escapeHtml(String(report.score)) + "<span style=\"font-size:1rem\">/100</span></div>" +
      "<p style=\"color:var(--text2);font-size:0.88rem\">" + escapeHtml(report.business.name) + " was named in " +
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
            leadStatus.classList.toggle("is-error", !result.ok);
          }).catch(function () {
            leadStatus.textContent = "Could not save that email. You can still book a strategy call.";
            leadStatus.classList.add("is-error");
          });
      });
    }
  }

  function poll(jobId, started) {
    fetch("/api/ai-visibility/status?jobId=" + encodeURIComponent(jobId))
      .then(function (res) { return res.json().then(function (data) { return { ok: res.ok, data: data }; }); })
      .then(function (result) {
        if (!result.ok) throw new Error(result.data.error || "Could not read check status.");
        if (result.data.status === "complete" && result.data.report) {
          setStatus("Score ready.");
          submitBtn.disabled = false;
          renderReport(result.data.report, jobId);
          return;
        }
        if (result.data.status === "error") {
          throw new Error(result.data.error || "The check failed.");
        }
        var progress = result.data.progress || {};
        var elapsed = Math.round((Date.now() - started) / 1000);
        setStatus("Checking ChatGPT, Gemini, and Perplexity… " +
          (progress.total ? progress.completed + " of " + progress.total + " answers. " : "") +
          elapsed + "s elapsed.");
        if (Date.now() - started > 180000) throw new Error("This check is taking longer than 3 minutes. Try again in a bit.");
        setTimeout(function () { poll(jobId, started); }, 2000);
      })
      .catch(function (error) {
        setStatus(error.message || "The check failed.", true);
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
    }).then(function (res) { return res.json().then(function (data) { return { ok: res.ok, status: res.status, data: data }; }); })
      .then(function (result) {
        if (result.data.cached && result.data.report) {
          setStatus("Loaded a recent cached score for this lookup.");
          submitBtn.disabled = false;
          renderReport(result.data.report, "");
          return;
        }
        if (!result.ok) {
          var extra = result.data.missing && result.data.missing.length ? " Missing: " + result.data.missing.join(", ") + "." : "";
          throw new Error((result.data.error || "Could not start the check.") + extra);
        }
        setStatus("Live check started. This usually takes 1–3 minutes.");
        poll(result.data.jobId, Date.now());
      })
      .catch(function (error) {
        setStatus(error.message || "Could not start the check.", true);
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
    if (cfg.killSwitch) {
      setStatus("Instant checks are paused. Request a full audit or book a strategy call.", true);
      submitBtn.disabled = true;
    } else if (!cfg.ready) {
      setStatus("Live checks need API keys in Netlify: OPENAI_API_KEY, GEMINI_API_KEY, and PERPLEXITY_API_KEY. You can still view the labeled sample report.");
    }
  }).catch(function () {
    setStatus("The score service is not reachable from this page yet. After deploy, add the API keys in Netlify.");
  });
})();
