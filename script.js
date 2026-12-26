const WEBHOOK_URL = "https://venuuuuu.app.n8n.cloud/webhook/resume-analyzer";

const form = document.getElementById("analyzerForm");
const button = document.getElementById("analyzeBtn");
const statusText = document.getElementById("status");
const resultSection = document.getElementById("result");

function renderList(id, items, tagClass = "") {
  const container = document.getElementById(id);
  container.replaceChildren();

  const values = Array.isArray(items)
    ? items
    : items && typeof items === "object"
      ? Object.keys(items)
          .sort((a, b) => Number(a) - Number(b))
          .map(key => items[key])
      : typeof items === "string" && items.trim()
        ? items.split(/\s*,\s*/)
        : [];

  if (values.length === 0) {
    const empty = document.createElement(
      tagClass ? "span" : "li"
    );
    empty.textContent = "None identified";
    container.appendChild(empty);
    return;
  }

  values.forEach(item => {
    const element = document.createElement(
      tagClass ? "span" : "li"
    );

    element.textContent = item;

    if (tagClass) {
      element.className = `tag ${tagClass}`;
    }

    container.appendChild(element);
  });
}

function findAnalysisResult(value, depth = 0) {
  if (depth > 6 || value == null) return null;

  if (typeof value === "string") {
    try {
      return findAnalysisResult(JSON.parse(value), depth + 1);
    } catch {
      return null;
    }
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      const result = findAnalysisResult(item, depth + 1);
      if (result) return result;
    }
    return null;
  }

  if (typeof value !== "object") return null;
  if (value.matchScore !== undefined || value.score !== undefined) {
    return value;
  }

  for (const key of ["$json", "body", "data", "output", "result", "response"]) {
    const result = findAnalysisResult(value[key], depth + 1);
    if (result) return result;
  }
  return null;
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  const resume =
    document.getElementById("resume").value.trim();

  const jobDescription =
    document.getElementById("jobDescription").value.trim();

  if (!resume || !jobDescription) {
    statusText.textContent = "Enter both fields.";
    return;
  }

  button.disabled = true;
  button.textContent = "Analyzing...";
  statusText.textContent = "Processing your resume...";
  resultSection.hidden = true;

  try {
    const response = await fetch(WEBHOOK_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        resume,
        jobDescription
      })
    });

    const responseText = await response.text();
    let data;

    try {
      data = responseText ? JSON.parse(responseText) : {};
    } catch {
      throw new Error(
        `Webhook returned invalid JSON (HTTP ${response.status}).`
      );
    }

    if (!response.ok) {
      const message = data.message || data.error || response.statusText;
      throw new Error(`Webhook error (HTTP ${response.status}): ${message}`);
    }

    const result = findAnalysisResult(data);
    if (!result) {
      const keys = data && typeof data === "object"
        ? Object.keys(data).join(", ")
        : typeof data;
      throw new Error(
        `No match score found in webhook response (HTTP ${response.status}; top-level: ${keys || "empty"}). Check the actual Respond to Webhook JSON in the browser Network tab.`
      );
    }
    data = result;

    if (data.success === false) {
      throw new Error(data.message || data.error || "Analysis failed.");
    }

    const score = Math.max(
      0, Math.min(100, Number(data.matchScore ?? data.score) || 0)
    );

    document.getElementById("score").textContent =
      `${score}%`;

    document.getElementById("progressFill").style.width =
      `${score}%`;

    renderList("matchingSkills", data.matchingSkills, "match");
    renderList("missingSkills", data.missingSkills, "missing");
    renderList("strengths", data.strengths);
    renderList("improvements", data.improvements);

    document.getElementById("summary").textContent =
      data.summary;

    resultSection.hidden = false;
    statusText.textContent = "Analysis completed.";
  } catch (error) {
    console.error(error);
    statusText.textContent =
      `Unable to analyze the resume: ${error.message}`;
  } finally {
    button.disabled = false;
    button.textContent = "Analyze Resume";
  }
});
