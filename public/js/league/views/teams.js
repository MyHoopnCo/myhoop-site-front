import { fetchTeams, fetchTeam } from "../api.js";
import { esc, loading, empty, failed } from "../ui.js";

// Teams and rosters: one card per team, the name opens the team page.

function playerLine(p) {
  const name = esc(`${p.first_name || ""} ${p.last_name || ""}`.trim());
  const link = p.slug ? `<a href="players.html?slug=${encodeURIComponent(p.slug)}">${name}</a>` : name;
  // Position and height show up once the API returns them.
  const details = [p.position, p.height_cm && `${p.height_cm} cm`].filter(Boolean).join(" · ");

  return `
    <li>
      <span><strong>${link}</strong> <span class="lg-muted">#${esc(p.jersey_number ?? "—")}</span></span>
      <span class="lg-muted">${esc(details)}</span>
    </li>`;
}

function card({ team, roster }) {
  return `
    <article class="lg-card lg-roster-card">
      <header>
        <h3><a class="lg-team-card" href="league.html?team=${encodeURIComponent(team.team_id)}">${esc(team.name)}</a></h3>
        <span class="lg-muted">${roster.length} player${roster.length === 1 ? "" : "s"}</span>
      </header>
      <ul>${roster.map(playerLine).join("")}</ul>
    </article>`;
}

export async function render(root, { season, meta }) {
  root.innerHTML = loading("Loading teams…");

  try {
    const { teams } = await fetchTeams(season.slug);

    if (teams.length === 0) {
      root.innerHTML = empty("No teams in this season yet.");
      return;
    }

    // One request per team (the API has no "all rosters" route).
    const details = await Promise.all(teams.map((t) => fetchTeam(t.team_id)));

    meta.textContent = `${teams.length} roster${teams.length > 1 ? "s" : ""}`;
    root.innerHTML = `<div class="lg-roster-grid">${details.map(card).join("")}</div>`;
  } catch (err) {
    root.innerHTML = failed(err);
  }
}