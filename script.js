const list = document.getElementById("internship-list");
const message = document.getElementById("message");
const count = document.getElementById("result-count");
const form = document.getElementById("filter-form");
const searchInput = document.getElementById("search");
const domainSelect = document.getElementById("domain");

let internships = [];

// 1. Load the data
async function loadInternships() {
  try {
    const response = await fetch("internships.json");
    if (!response.ok) throw new Error("HTTP " + response.status);
    const data = await response.json();
    internships = data.internships;
    fillDomains();
    applyFilters();
  } catch (error) {
    count.textContent = "";
    showMessage("Sorry, we couldn't load the internships. Please refresh and try again.", true);
  }
}

// 2. Build the domain dropdown from the data
function fillDomains() {
  const domains = [...new Set(internships.map((item) => item.domain))];
  domains.forEach((domain) => {
    const option = document.createElement("option");
    option.value = domain;
    option.textContent = domain;
    domainSelect.appendChild(option);
  });
}

// 3. Filter by search text + domain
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

// 4. Draw the cards
function render(items) {
  list.innerHTML = "";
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
    const s = document.createElement("li");
    s.textContent = skill;
    skills.appendChild(s);
  });

  const openings = document.createElement("p");
  openings.className = "openings";
  openings.textContent = item.openings + (item.openings === 1 ? " opening" : " openings");

  li.append(title, domain, meta, skills, openings);
  return li;
}

// 5. Empty / error messages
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

// 6. Events
form.addEventListener("input", applyFilters);
form.addEventListener("submit", (event) => event.preventDefault());
form.addEventListener("reset", () => setTimeout(applyFilters, 0)); // wait for the form to actually clear

loadInternships();