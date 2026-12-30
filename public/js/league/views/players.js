import { fetchLeaders } from "../api.js";
import { esc, loading, empty, failed } from "../ui.js";

// Player stats table. Only players with a public profile and enough games
// are returned by the API (50 at most).

const COLUMNS = ["Player", "Team", "Pos", "GP", "PPG", "RPG", "APG", "FG%", "EFF"];

const value = (v) => esc(v ?? "—");

function row(p) {
  const name = esc(`${p.first_name || ""} ${p.last_name || ""}`.trim());
  const link = p.slug ? `<a href="players.html?slug=${encodeURIComponent(p.slug)}">${name}</a>` : name;

  return `
    <tr>
      <td class="lg-cell-player">${link} <span class="lg-muted">#${value(p.jersey_number)}</span></td>
      <td>${value(p.team_name)}</td>
      <td>${value(p.position)}</td>
      <td>${value(p.gp)}</td>
      <td class="lg-stat">${value(p.ppg)}</td>
      <td class="lg-stat">${value(p.rpg)}</td>
      <td class="lg-stat">${value(p.apg)}</td>
      <td>${value(p.fg_pct)}</td>
      <td class="lg-eff">${value(p.eff)}</td>
    </tr>`;
}

export async function render(root, { season, meta }) {
  root.innerHTML = loading("Loading players…");

  try {
    const { leaders } = await fetchLeaders(season.slug, { stat: "ppg", limit: 50 });

    if (leaders.length === 0) {
      root.innerHTML = empty("No published player stats yet.");
      return;
    }

    meta.textContent = `${leaders.length} player${leaders.length > 1 ? "s" : ""}`;
    root.innerHTML = `
      <div class="lg-table-wrap">
        <table class="lg-table lg-players">
          <thead><tr>${COLUMNS.map((c) => `<th>${c}</th>`).join("")}</tr></thead>
          <tbody>${leaders.map(row).join("")}</tbody>
        </table>
      </div>`;
  } catch (err) {
    root.innerHTML = failed(err);
  }
}