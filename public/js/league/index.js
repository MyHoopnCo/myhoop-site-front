/*
  League hub: a sidebar (city and league) next to the selected season.

  Addresses:
    league.html?season=<slug>&tab= players|standings|teams|schedule
    league.html?type=leagues|myhoop&city=<city>   sidebar filters
    league.html?team=<id>                         team page
*/

import { fetchOrganizations, fetchAllSeasons, fetchSeason, fetchLeaders } from "./api.js";
import { esc, empty, failed } from "./ui.js";

import * as players from "./views/players.js";
import * as standings from "./views/standings.js";
import * as teams from "./views/teams.js";
import * as schedule from "./views/schedule.js";
import * as team from "./views/team.js";

const VIEWS = {
  players:   { label: "Player Stats",    module: players },
  standings: { label: "Standings",       module: standings },
  teams:     { label: "Teams & Rosters", module: teams },
  schedule:  { label: "Schedule",        module: schedule },
};

const TYPES = { "": "All", leagues: "Leagues", myhoop: "MyHoop Competitions" };

const LEADERS = [
  { key: "ppg", title: "Scoring leader",  unit: "PPG" },
  { key: "rpg", title: "Rebound leader",  unit: "RPG" },
  { key: "apg", title: "Assist leader",   unit: "APG" },
];

const page = document.getElementById("league-page");
const params = new URLSearchParams(window.location.search);

// Current address with some values changed. An empty value removes the key.
function url(changes) {
  const next = new URLSearchParams(params);
  for (const [key, val] of Object.entries(changes)) {
    if (val) next.set(key, val);
    else next.delete(key);
  }
  return esc(`league.html?${next}`);
}

const chip = (label, href, active, extra = "") =>
  `<a class="lg-chip ${extra} ${active ? "is-active" : ""}" href="${href}">${esc(label)}</a>`;

// One sidebar entry per partner league (all its seasons), one per MyHoop competition.
function toEntries(seasons, organizations) {
  const hosts = new Set(organizations.filter((o) => o.kind === "host").map((o) => o.slug));
  const entries = new Map();

  for (const s of seasons) {
    const isHost = hosts.has(s.organization_slug);
    const key = isHost ? s.slug : s.organization_slug;
    if (!entries.has(key)) {
      entries.set(key, { isHost, name: isHost ? s.name : s.organization_name, latest: s, seasons: [] });
    }
    entries.get(key).seasons.push(s);
  }
  return [...entries.values()];
}

function entryCard(entry, selected) {
  const s = entry.latest;
  const label = entry.isHost
    ? `MyHoop competition${s.competition_type ? ` · ${s.competition_type}` : ""}`
    : "League · 5v5";
  // Counts and data dot appear once the API returns these fields.
  const counts = s.team_count != null ? `${s.team_count} teams · ${s.player_count} players` : "";

  return `
    <a class="lg-card lg-entry ${entry === selected ? "is-active" : ""}" href="${url({ season: s.slug, phase: "" })}">
      <span class="lg-entry-top">
        <span>${esc(label)}</span>
        ${s.has_stats ? `<span class="lg-dot" title="Player data available"></span>` : ""}
      </span>
      <span class="lg-entry-name">${esc(entry.name)}</span>
      <span class="lg-muted">${esc(counts)}</span>
    </a>`;
}

function sidebar(entries, selected) {
  const type = params.get("type") || "";
  const city = params.get("city") || "";
  const cities = [...new Set(entries.map((e) => e.latest.city).filter(Boolean))];

  const shown = entries.filter((e) =>
    (!type || e.isHost === (type === "myhoop")) && (!city || e.latest.city === city));

  const groups = new Map();
  for (const entry of shown) {
    const key = entry.latest.city || "";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(entry);
  }

  const noun = type === "myhoop" ? "competition" : "league";
  const count = shown.filter((e) => e.isHost === (type === "myhoop")).length;

  return `
      <p class="lg-side-head">
        <strong>Select city &amp; league</strong>
        <span class="lg-muted">${count} ${noun}${count === 1 ? "" : "s"}</span>
      </p>
      ${cities.length ? `
        <div class="lg-chips">
          ${chip("All cities", url({ city: "" }), !city)}
          ${cities.map((c) => chip(c, url({ city: c }), c === city)).join("")}
        </div>` : ""}
      ${[...groups].map(([name, list]) => `
        ${name ? `<h2 class="lg-side-city">${esc(name)}</h2>` : ""}
        ${list.map((e) => entryCard(e, selected)).join("")}`).join("")
        || empty("Nothing matches this filter.")}`;
}

function banner(entry, season) {
  const meta = [
    entry.latest.city,
    entry.isHost ? "MyHoop competition" : "League",
    season.season_label,
  ].filter(Boolean).join(" · ");

  const select = entry.seasons.length < 2 ? "" : `
    <label class="lg-select">
      <span>Season</span>
      <select id="lg-season-select">
        ${entry.seasons.map((s) => `
          <option value="${esc(s.slug)}" ${s.slug === season.slug ? "selected" : ""}>
            ${esc(s.season_label || s.name)}
          </option>`).join("")}
      </select>
    </label>`;

  // Keeps the difference between MyHoop and a partner league visible.
  const hosted = entry.isHost
    ? "Organized by MyHoop."
    : `A partner league hosted on MyHoop. Schedule, scores and stats are provided by ${esc(season.organization_name)}.`;

  return `
      <div class="lg-banner-top">
        <div>
          <p class="lg-banner-meta">${esc(meta)}</p>
          <h2 class="lg-banner-name">${esc(entry.name)}</h2>
        </div>
        ${select}
      </div>
      <div id="lg-leaders"></div>
      <p class="lg-hosted">${hosted}</p>`;
}

async function drawLeaders(slug) {
  try {
    const { boards } = await fetchLeaders(slug, { limit: 1 });
    const cards = LEADERS.filter((l) => boards[l.key]?.length).map((l) => {
      const p = boards[l.key][0];
      return `
        <div class="lg-leader">
          <span>${l.title}</span>
          <strong>${esc(`${p.first_name} ${p.last_name}`)} ${esc(p.value)} ${l.unit}</strong>
          <span>${esc(p.team_name || "")}</span>
        </div>`;
    });
    document.getElementById("lg-leaders").innerHTML = cards.length
      ? `<div class="lg-leaders">${cards.join("")}</div>`
      : "";
  } catch (_) {
    // The leader cards are optional: the rest of the page still works.
  }
}

function tabsBar(active, phases = []) {
  const phaseId = params.get("phase") || "";
  // The phase filter only applies to standings and schedule.
  const usePhases = ["standings", "schedule"].includes(active) && phases.length > 1;

  const phaseSelect = !usePhases ? "" : `
    <label class="lg-select">
      <span>Phase</span>
      <select id="lg-phase-select">
        <option value="">All phases</option>
        ${phases.map((p) => `
          <option value="${esc(p.phase_id)}" ${p.phase_id === phaseId ? "selected" : ""}>${esc(p.name)}</option>`).join("")}
      </select>
    </label>`;

  return `
      <div class="lg-chips">
        ${Object.entries(VIEWS).map(([key, v]) => chip(v.label, url({ tab: key }), key === active, "lg-tab")).join("")}
      </div>
      ${phaseSelect}
      <span class="lg-muted" id="lg-meta"></span>`;
}

function onSelect(id, key) { 
  const select = document.getElementById(id);
  select?.addEventListener("change", () => {
    const next = new URLSearchParams(params);
    if (select.value) next.set(key, select.value);
    else next.delete(key);
    if (key === "season") next.delete("phase");
    window.location.search = next.toString();
  });
}

const el = (id)=> document.getElementById(id);

async function renderHub() {
  // Old "?tab=leaders" links open the player stats.
  const requestedTab = params.get("tab") === "leaders" ? "players" : params.get("tab");
  const tab = VIEWS[requestedTab] ? requestedTab : "players";
  const type = params.get("type") || "";

  // Filters and tabs need no data: show them right away.
  el("lg-types").innerHTML = Object.entries(TYPES).map(([key, label]) => chip(label, url({ type: key }), key === type)).join("");
  el("lg-tabs").innerHTML = tabsBar(tab);

  const [organizations, seasons] = await Promise.all([fetchOrganizations(), fetchAllSeasons()]);
  if (seasons.length === 0) {
    clearPlaceholders(empty("No league is published yet."));
    return;
  }

  const entries = toEntries(seasons, organizations);
  const requested = params.get("season");
  const selected =
    entries.find((e) => e.seasons.some((s) => s.slug === requested)) ||
    entries.find((e) => !e.isHost) ||
    entries[0];
  el("lg-side").innerHTML = sidebar(entries, selected); 

  const slug = selected.seasons.some((s) => s.slug === requested) ? requested : selected.latest.slug;
  const season = await fetchSeason(slug);
  el("lg-banner").innerHTML = banner(selected, season);
  el("lg-tabs").innerHTML = tabsBar(tab, season.phases);

  onSelect("lg-season-select", "season");
  onSelect("lg-phase-select", "phase");
  drawLeaders(season.slug);

  await VIEWS[tab].module.render(el("lg-view"), {
    season,
    phaseId: params.get("phase") || undefined,
    meta: el("lg-meta"),
  });
}

// Nothing to show: remove the grey bars and put the message in the main area.
function clearPlaceholders(message) {
    page.querySelectorAll(".lg-bar").forEach((bar) => bar.remove());
    el("lg-view").innerHTML = message;
  }

async function init() {
  if (!page) return;
  const teamId = params.get("team");

  try {
    // The team page replaces the whole hub layout.
    if (teamId) await team.render(page, { teamId });
    else await renderHub();
  } catch (err) {
    if (teamId) page.innerHTML = failed(err);
    else clearPlaceholders(failed(err));
  }
}

init();