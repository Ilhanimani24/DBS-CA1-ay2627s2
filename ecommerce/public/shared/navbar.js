// All pages render the same navigation. The login flow stores the member's session.
const navbar = document.querySelector(".navbar");
const signedIn = Boolean(localStorage.getItem("token"));

navbar.innerHTML = `
  <a class="nav-brand" href="${signedIn ? "/product/retrieve/" : "/auth/login/"}">
    <span class="nav-icon" aria-hidden="true">💧</span> HydroMax Shop
  </a>
  <div class="nav-links"></div>`;

const links = navbar.querySelector(".nav-links");
function addLink(label, href) {
  const link = document.createElement("a");
  link.className = "nav-link";
  link.textContent = label;
  link.href = href;
  if (location.pathname.replace(/\/$/, "") === href.slice(0, -1)) {
    link.setAttribute("aria-current", "page");
  }
  links.append(link);
}

if (signedIn) {
  const welcome = document.createElement("span");
  welcome.className = "nav-welcome";
  const username = document.createElement("strong");
  username.id = "navUsername";
  username.textContent = localStorage.getItem("username") || "User";
  welcome.append("Welcome, ", username);
  links.append(welcome);

  addLink("My Reviews", "/review/retrieve/all/");
  addLink("Write a Review", "/review/create/");

  const logoutButton = document.createElement("button");
  logoutButton.className = "btn-logout";
  logoutButton.type = "button";
  logoutButton.textContent = "Logout";
  logoutButton.addEventListener("click", () => {
    localStorage.clear();
    location.replace("/auth/login/");
  });
  links.append(logoutButton);
} else {
  addLink("Login", "/auth/login/");
  addLink("Register", "/auth/register/");
}
