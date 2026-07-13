import { startApp } from "./src/app.js";

startApp().catch((error) => {
  console.error(error);
  const app = document.querySelector("#app");
  app.innerHTML = `<main class="fatal"><span>🚧</span><h1>じゅんびに しっぱいしました</h1><p>ページを もういちど ひらいてください。</p><button id="reloadApp">もういちど</button></main>`;
  app.querySelector("#reloadApp").addEventListener("click", () => location.reload());
  app.removeAttribute("aria-busy");
});
