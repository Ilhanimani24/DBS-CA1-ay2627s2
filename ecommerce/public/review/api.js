export async function request(url, options = {}) {
  const token = localStorage.getItem("token");
  if (!token) {
    window.location.replace("/auth/login");
    throw new Error("Please log in.");
  }
  // Send the login token with each request so Express can identify the member.
  const response = await fetch(url, {
    ...options,
    headers: { ...options.headers, Authorization: `Bearer ${token}` },
  });
  if (response.status === 401 || response.status === 403) {
    window.location.replace("/auth/login");
    throw new Error("Please log in again.");
  }
  const data = await response.json();
  // Throw the API's message so the calling page can display the reason a request failed.
  if (!response.ok) throw new Error(data.message || "The request failed. Try again.");
  return data;
}
