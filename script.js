const list = document.getElementById("internship-list");
const message = document.getElementById("message");
const count = document.getElementById("result-count");
const form = document.getElementById("filter-form");
const searchInput = document.getElementById("search");
const domainSelect = document.getElementById("domain");
const retryButton = document.getElementById("retry-load");
const applicationForm = document.getElementById("application-form");
const applicationSelect = document.getElementById("application-internship");
const applicationMessage = document.getElementById("application-message");
const submitApplicationButton = document.getElementById("submit-application");

let internships = [];

async function loadInternships() {
  count.textContent = "";
  list.replaceChildren();
  retryButton.hidden = true;
  showMessage("Loading internships...", false);

  try {
    const response = await fetch("/api/internships?limit=100");
    if (!response.ok) throw new Error("HTTP " + response.status);
    const result = await response.json();
    if (!Array.isArray(result.data)) throw new Error("Invalid API response");
    internships = result.data;
    fillDomains();
    fillApplicationOptions();
    applyFilters();
  } catch (error) {
    count.textContent = "";
    showMessage("Sorry, we couldn't load the internships. Please try again.", true);
    retryButton.hidden = false;
  }
}

function fillDomains() {
  domainSelect.replaceChildren(new Option("All domains", "all"));
  const domains = [...new Set(internships.map((item) => item.domain))];
  domains.forEach((domain) => domainSelect.add(new Option(domain, domain)));
}

function fillApplicationOptions() {
  applicationSelect.replaceChildren(new Option("Choose an internship", ""));
  internships.forEach((item) => {
    const option = new Option(item.title + " — " + item.location, item.id);
    option.disabled = item.openings === 0;
    if (option.disabled) option.textContent += " (no openings)";
    applicationSelect.add(option);
  });
}

function applyFilters() {
  const query = searchInput.value.trim().toLowerCase();
  const domain = domainSelect.value;

  const filtered = internships.filter((item) => {
    const matchesDomain = domain === "all" || item.domain === domain;
    const text = [item.title, item.domain, item.location, item.mode, ...item.skills]
      .join(" ")
      .toLowerCase();
    return matchesDomain && text.includes(query);
  });

  render(filtered);
}

function render(items) {
  list.replaceChildren();
  hideMessage();

  if (items.length === 0) {
    count.textContent = "0 internships found";
    showMessage("No internships match your search. Try a different keyword or clear the filters.", false);
    return;
  }

  count.textContent = items.length + (items.length === 1 ? " internship found" : " internships found");
  items.forEach((item) => list.appendChild(createCard(item)));
}

function createCard(item) {
  const li = document.createElement("li");
  li.className = "card";

  const title = document.createElement("h3");
  title.textContent = item.title;

  const domain = document.createElement("p");
  domain.className = "badge";
  domain.textContent = item.domain;

  const meta = document.createElement("p");
  meta.className = "meta";
  meta.textContent = item.mode + " · " + item.location;

  const skills = document.createElement("ul");
  skills.className = "skills";
  skills.setAttribute("aria-label", "Skills needed");
  item.skills.forEach((skill) => {
    const skillItem = document.createElement("li");
    skillItem.textContent = skill;
    skills.appendChild(skillItem);
  });

  const openings = document.createElement("p");
  openings.className = "openings";
  openings.textContent = item.openings + (item.openings === 1 ? " opening" : " openings");

  const applyButton = document.createElement("button");
  applyButton.type = "button";
  applyButton.textContent = item.openings === 0 ? "No openings" : "Apply for this internship";
  applyButton.disabled = item.openings === 0;
  applyButton.addEventListener("click", () => {
    applicationSelect.value = item.id;
    document.getElementById("apply").scrollIntoView({ behavior: "smooth" });
    document.getElementById("applicant-name").focus({ preventScroll: true });
  });

  li.append(title, domain, meta, skills, openings, applyButton);
  return li;
}

function showMessage(text, isError) {
  message.textContent = text;
  message.setAttribute("role", isError ? "alert" : "status");
  message.classList.toggle("error", isError);
  message.hidden = false;
}

function hideMessage() {
  message.hidden = true;
  message.textContent = "";
}

function setApplicationMessage(text, isError) {
  applicationMessage.textContent = text;
  applicationMessage.classList.toggle("error", isError);
  applicationMessage.hidden = false;
}

form.addEventListener("input", applyFilters);
form.addEventListener("submit", (event) => event.preventDefault());
form.addEventListener("reset", () => setTimeout(applyFilters, 0));
retryButton.addEventListener("click", loadInternships);

applicationForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  applicationMessage.hidden = true;
  submitApplicationButton.disabled = true;
  submitApplicationButton.textContent = "Submitting...";

  const application = Object.fromEntries(new FormData(applicationForm));

  try {
    const response = await fetch("/api/applications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(application)
    });
    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.error?.message || "We couldn't submit your application.");
    }

    applicationForm.reset();
    setApplicationMessage("Application submitted. Thank you for applying!", false);
  } catch (error) {
    setApplicationMessage(
      error instanceof TypeError
        ? "We couldn't reach the server. Check your connection and try again."
        : error.message,
      true
    );
  } finally {
    submitApplicationButton.disabled = false;
    submitApplicationButton.textContent = "Submit application";
  }
});

loadInternships();
