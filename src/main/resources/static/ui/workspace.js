"use strict";
const workspace = (() => {
  const root = $("#workspace"),
    ops = "admin/operations/";
  let page = "overview",
    filter = {},
    version = 0,
    me,
    role,
    activity = [],
    confirmAction;
  const titles = {
    notifications: "Notifications",
    profile: "My profile",
    calendar: "Availability",
    reports: "Performance",
    queue: "Action queue",
    overview: "Overview",
    properties: "Properties",
    reservations: "Reservations",
    accounts: "People",
    payouts: "Payouts",
    audit: "Activity log",
    database: "Database",
    itinerary: "My stays",
    messages: "Messages",
    hosting: "Become a host",
  };
  const marks = {
    help: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4 3q-1 0-1 2m0 3v.1",
    shield: "M12 2l9 4v6q0 6-9 10-9-4-9-10V6zM8 12l3 3 5-6",
    lock: "M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3",
    right: "M9 5l7 7-7 7",
    logout: "M10 4H4v16h6M9 12h12m-5-5 5 5-5 5",
    compass: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M16 8l-3 6-6 3 3-6z",
    panels: "M3 4h18v16H3zM9 4v16",
    lines: "M3 6h18M3 12h18M3 18h18",
    reload: "M20 10a8 8 0 1 0-1 7M20 4v6h-6",
    notifications: "M5 10a7 7 0 0 1 14 0v4l2 3H3l2-3zM10 20q2 3 4 0",
    profile: "M17 7a5 5 0 1 1-10 0 5 5 0 1 1 10 0M3 22v-2a9 6 0 0 1 18 0v2",
    queue: "M4 5h16v15H4zM7 10l2 2 6-6M8 16h8",
    reports: "M4 20V10h3v10zM11 20V4h3v16zM18 20V8h3v12z",
    overview: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
    properties: "M3 11l9-8 9 8v10h-6v-7H9v7H3z",
    reservations: "M3 5h18v16H3zM7 3v4m10-4v4M3 10h18m-14 5h3m4 0h3",
    accounts:
      "M13 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0M2 21a7 6 0 0 1 14 0m0-17q7 4 0 8m1 3q5 1 5 6",
    payouts: "M3 5h18v15H3zM3 9h18M7 15h4",
    audit: "M3 12h4l3-8 4 16 3-8h4",
    database:
      "M3 6a9 3 0 1 1 18 0 9 3 0 1 1-18 0v12a9 3 0 0 0 18 0V6M3 12a9 3 0 0 0 18 0",
    messages: "M3 4h18v13H9l-6 4zM7 9h10m-10 4h6",
    itinerary: paths.pin,
    hosting: "M12 3v18M3 12h18",
  };
  Object.assign(paths, marks);
  const control = (task, label, id = "", cls = "") =>
    `<button type="button" class="${cls}" data-work="${task}" data-key="${esc(id)}">${esc(label)}</button>`;
  const badge = (s) =>
    `<span class="status ${esc(s)}">${esc(s.replaceAll("_", " ").toLowerCase())}</span>`;
  const roleOf = (u) =>
    u.roles.includes("Admin")
      ? "Admin"
      : u.roles.includes("Manager")
        ? "Host"
        : "Guest";
  const stamp = (s) =>
    new Date(s).toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  const short = (s) =>
    new Date(s + "T12:00:00").toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    });
  const empty = (s) => `<p class="nothing">${esc(s)}</p>`;
  const title = (s, more = "") =>
    `<div class="row section-head"><h3>${esc(s)}</h3>${more}</div>`;
  const block = (s) => `<section class="sheet">${s}</section>`;
  const jump = (id, label) => control("go", label, id, "plain");
  const table = (head, rows, none = "No records match these filters.") =>
    !rows.length
      ? empty(none)
      : `<div class="scroll-table" tabindex="0"><table><thead><tr>${head.map((x) => `<th>${esc(x)}</th>`).join("")}</tr></thead><tbody>${rows.map((row) => `<tr>${row.map((x) => `<td>${x}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  const stats = (items) =>
    `<div class="figures">${items.map(([name, value], i) => `<div><small>${icon((role === "Admin" && page === "overview" ? ["accounts", "properties", "queue", "audit"] : ["reports", "calendar", "reservations", "queue"])[i] || "overview")} ${esc(name)}</small><strong>${esc(value)}</strong></div>`).join("")}</div>`;
  const pager = (r) =>
    `<div class="paging"><span>${r.total} records</span>${r.page > 0 ? control("page", "Previous", r.page - 1) : ""}<span>${r.page + 1} / ${r.pages || 1}</span>${r.page + 1 < r.pages ? control("page", "Next", r.page + 1) : ""}</div>`;
  const pick = (key, label, items) =>
    `<select name="${key}" aria-label="${label}"><option value="">${label}</option>${items.map(([k, v]) => `<option value="${esc(k)}" ${String(filter[key]) === String(k) ? "selected" : ""}>${esc(v)}</option>`).join("")}</select>`;
  const field = (key, hint, type = "search") =>
    `<input type="${type}" aria-label="${hint}" placeholder="${hint}" name="${key}" value="${esc(filter[key])}" ${type === "number" ? 'min="1"' : ""}>`;
  const filters = (s) =>
    `<form class="toolbar">${s}<button class="primary">Apply</button>${control("reset", "Reset")}</form>`;
  const params = () =>
    new URLSearchParams(Object.entries(filter).filter(([, v]) => v !== ""));
  const statusNames = [
    "CONFIRMED",
    "RESERVED",
    "REQUESTED",
    "CANCELLED",
    "PENDING",
  ];
  const ledgerRow = (b) => [
    `<b>#${b.id} · ${esc(b.hotel)}</b><small>${esc(b.guest)} · ${esc(b.room)}</small>`,
    short(b.checkIn) + " – " + short(b.checkOut),
    badge(b.status),
    money(b.amount),
    control("detail", "View", b.id),
  ];
  function plot(summary) {
    const days = Array.from({ length: 14 }, (_, i) => {
      const d = new Date(summary.today + "T12:00:00Z");
      d.setUTCDate(d.getUTCDate() + i - 7);
      const iso = d.toISOString().slice(0, 10);
      return {
        iso,
        count: summary.arrivals.find((x) => x.arrival === iso)?.quantity || 0,
      };
    });
    const max = Math.max(1, ...days.map((d) => d.count));
    return block(
      title(
        "Confirmed arrivals",
        `<small>${short(days[0].iso)} – ${short(days.at(-1).iso)}</small>`,
      ) +
        `<div class="chart">${days.map(({ iso, count }) => `<div class="${iso === summary.today ? "today" : ""}" title="${short(iso)} · ${count} arrivals"><b>${count || ""}</b><i style="height:${(count / max) * 74 + 3}px"></i><span>${iso === summary.today ? "Today" : iso.slice(-2)}</span></div>`).join("")}</div>`,
    );
  }
  const profileFields = [
    ["name", "Full name", 100, "name"],
    ["phone", "Phone number", 30, "tel"],
    ["city", "Home city", 80, "address-level2"],
    ["country", "Country or region", 80, "country-name"],
    ["occupation", "Occupation", 100, "organization-title"],
    ["languages", "Languages spoken", 120, "off"],
  ];
  const progress = (p) =>
    Math.round(
      ([...profileFields.map(([k]) => k), "bio", "timeZone"].filter((k) =>
        p[k]?.trim(),
      ).length *
        100) /
        8,
    );
  function profileCard(p) {
    const percent = progress(p);
    return `<section class="sheet idcard"><div class="monogram">${esc(p.name.slice(0, 1).toUpperCase())}</div><h3>${esc(p.name)}</h3><p>${esc(p.email)}</p>${badge(role)}<hr><div class="row"><b>Profile complete</b><strong>${percent}%</strong></div><progress value="${percent}" max="100"></progress><small>Member since ${esc(me.createdAt?.slice(0, 10))} · #${me.id}</small>${page === "profile" ? btn("logout", "Sign out") : jump("profile", "Edit profile →")}</section>`;
  }
  async function profile() {
    const [p, signIns] = await Promise.all([
      api("users/profile"),
      api("workspace/sign-ins"),
    ]);
    const zones = [
      ...new Set(
        [
          "UTC",
          ...Intl.supportedValuesOf("timeZone"),
          Intl.DateTimeFormat().resolvedOptions().timeZone,
          p.timeZone,
        ].filter(Boolean),
      ),
    ].sort();
    return `<div class="account-grid"><div class="stack">${profileCard(p)}${block(title("Recent sign-ins") + (signIns.map((t) => `<div class="feedrow"><span>${icon("profile")}</span><div><b>${esc(new Date(t).toLocaleDateString(undefined, { dateStyle: "medium", timeZone: p.timeZone || undefined }))}</b><small>${esc(new Date(t).toLocaleTimeString(undefined, { timeStyle: "short", timeZone: p.timeZone || undefined }))}</small></div></div>`).join("") || empty("Sign-ins appear here after you log in.")))}</div><section class="sheet">${title("Personal information")}<p>Only you can see your phone number and time zone here. Administrators can review your other details for hosting applications.</p>
 <form id="personal">
 ${profileFields.map(([key, label, max, auto]) => `<label>${label}<input name="${key}" autocomplete="${auto}" maxlength="${max}" ${key === "name" ? "required" : key === "phone" ? 'type="tel" placeholder="+1 555 010 1234"' : ""} value="${esc(p[key])}"></label>`).join("")}
 <label class="wide">Notification time zone<select name="timeZone"><option value="">Device time</option>${zones.map((z) => `<option ${p.timeZone === z ? "selected" : ""}>${esc(z)}</option>`).join("")}</select></label>
 <label class="wide">About me<textarea name="bio" maxlength="600" rows="5" placeholder="Share your travel interests or hosting experience">${esc(p.bio)}</textarea></label>
 <div class="wide row"><button type="reset">Discard changes</button><button class="primary">Save profile</button></div>
 </form></section></div>`;
  }
  let unread = 0,
    lastAccount,
    pollVersion = 0;
  function paintCount(count) {
    unread = count;
    document.querySelectorAll("[data-count]").forEach((el) => {
      el.textContent = count > 99 ? "99+" : String(count);
      el.hidden = !count;
    });
  }
  function connection(ok) {
    const indicator = root.querySelector(".connection");
    if (!indicator) return;
    indicator.classList.toggle("online", ok);
    indicator.textContent = ok ? "Connected" : "Reconnecting";
    indicator.title = ok
      ? "Notifications checked at " + new Date().toLocaleTimeString()
      : "Notification check failed. Retrying every 15 seconds.";
  }
  async function syncInbox() {
    if (!user || document.hidden) return;
    const account = user.id,
      seq = ++pollVersion;
    try {
      const n = await api("notifications/unread");
      if (account !== user?.id || seq !== pollVersion) return;
      if (lastAccount === account && n > unread) {
        if (root.hidden || page !== "notifications")
          say("New notification received");
        if (!root.hidden && page === "notifications" && !dialog.open)
          guard(() => open(page, filter));
      }
      connection(true);
      lastAccount = account;
      paintCount(n);
    } catch {
      if (seq === pollVersion && account === user?.id) connection(false);
    }
  }
  setInterval(syncInbox, 15000);
  document.addEventListener("visibilitychange", syncInbox);
  const bell = () =>
    `<button class="bell" type="button" data-work="go" data-key="notifications" aria-label="Notifications">${icon("notifications")}<b data-count hidden></b></button>`;
  $("#account").insertAdjacentHTML("beforebegin", bell());
  $("header .bell").hidden = !user;
  if (user) syncInbox();
  async function notifications() {
    const [r, p] = await Promise.all([
      api("notifications?" + params()),
      api("users/profile"),
    ]);
    const unreadOnly = filter.unread === "true";
    return block(
      `<div class="batch">${control("go", "All updates", "notifications", unreadOnly ? "" : "primary")}${control("unread", "Unread only", "", unreadOnly ? "primary" : "")}${control("markAll", "Mark all as read", "", "plain")}</div>` +
        (r.items
          .map((n) => {
            const dest = Object.hasOwn(titles, n.destination)
              ? n.destination
              : "overview";
            const time = new Date(n.createdAt).toLocaleString("en-US", {
              dateStyle: "medium",
              timeStyle: "short",
              timeZone: p.timeZone || undefined,
            });
            return `<article class="update ${n.readAt ? "" : "fresh"}"><span>${icon(dest)}</span><div><small>${esc(n.kind.replaceAll("_", " "))} · ${esc(time)}</small><h3>${esc(n.subject)}</h3><p>${esc(n.message)}</p><div class="actions">${control("follow", titles[dest] + " →", n.id + "-" + dest, "plain")}${control(n.readAt ? "unsee" : "seen", n.readAt ? "Mark unread" : "Mark read", n.id)}</div></div></article>`;
          })
          .join("") ||
          empty(
            unreadOnly
              ? "All caught up."
              : "New booking, payment, message and account updates will appear here.",
          )) +
        pager(r),
    );
  }
  async function adminOverview() {
    const [db, users, events, mix] = await Promise.all([
      api(ops + "database"),
      api("admin/accounts?pending=true"),
      api(ops + "audit"),
      api(ops + "activity-mix"),
    ]);
    return (
      stats([
        ["Accounts", db.rows.Accounts],
        ["Properties", db.rows.Properties],
        ["Hosting requests", users.total],
        ["Audit events", db.rows["Audit events"]],
      ]) +
      `<div class="split analytics">${activityMix(mix)}${block(
        title(
          "Hosting applications",
          control("applications", "Review all", "", "plain"),
        ) +
          (users.items
            .slice(0, 4)
            .map(
              (u) =>
                `<div class="feedrow"><span>${icon("accounts")}</span><div><b>${esc(u.name)}</b><small>${esc(u.email)}</small></div>${control("member", "Profile", u.id)}</div>`,
            )
            .join("") || empty("No applications awaiting review.")) +
          title("Database connection", jump("database", "Inspect →")) +
          `<div class="feedrow"><span>${icon("database")}</span><div><b>${esc(db.engine)} · ${esc(db.storage)}</b><small>${db.connected ? "Connected" : "Unavailable"}</small></div></div>`,
      )}
 </div>${block(
   title("Recent activity", jump("audit", "Full log →")) +
     events.items
       .slice(0, 5)
       .map(
         (e) =>
           `<div class="feedrow"><span>${icon("audit")}</span><div><b>${esc(e.category)} · ${esc(e.action)}</b><small>${stamp(e.occurredAt)} · ${e.status || "Recorded"}</small></div>${control("trace", "Trace", e.requestId, "plain")}</div>`,
       )
       .join(""),
 )}`
    );
  }
  async function overview() {
    if (role === "Admin") return adminOverview();
    if (role === "Guest") {
      const [trips, likes, threads, person] = await Promise.all([
        api("bookings/my-bookings"),
        api("wishlists"),
        api("conversations"),
        api("users/profile"),
      ]);
      const next = trips
        .filter((x) => x.status !== "CANCELLED" && x.checkOutDate > date(0))
        .sort((a, b) => a.checkInDate.localeCompare(b.checkInDate));
      return (
        stats([
          ["Upcoming & current", next.length],
          ["Saved stays", likes.length],
          ["Unread messages", threads.reduce((a, b) => a + b.unreadCount, 0)],
          [
            "Awaiting payment",
            next.filter((x) => x.status === "RESERVED").length,
          ],
        ]) +
        (!next.length
          ? `<div class="escapes">${destinations.map(([name], i) => `<button data-act="discover" data-id="${i}"><img alt="" src="${destinationImage(i)}"><span>${esc(name.split(",")[0])} <b>↗</b></span></button>`).join("")}</div>`
          : "") +
        `<div class="traveler">${profileCard(person)}<div class="stack">` +
        block(
          title("Your next stays", btn("home", "Find a stay", "", "primary")) +
            guestTable(next),
        ) +
        block(
          title("Saved for later", btn("saved", "Browse saved stays")) +
            `<div class="saved-grid">${
              likes
                .slice(0, 4)
                .map(
                  (l) =>
                    `<div>${photo(l.photos?.[0])}<b>${esc(l.hotelName)}</b><small>${esc(l.hotelCity)}</small></div>`,
                )
                .join("") ||
              empty("Tap the heart on a property to save it here.")
            }</div>`,
        ) +
        hosting() +
        "</div></div>"
      );
    }
    const [summary, latest, slots, properties] = await Promise.all([
      api(ops + "overview"),
      api(ops + "reservations"),
      api(ops + "calendar?start=" + date(0)),
      api(admin),
    ]);
    const count = (s) =>
      summary.totals.find((t) => t.state === s)?.quantity || 0;
    const total = summary.totals.reduce((sum, t) => sum + t.quantity, 0);
    const value =
      summary.totals.find((x) => x.state === "CONFIRMED")?.amount || 0;
    return (
      stats([
        ["Confirmed value", money(value)],
        ["Active properties", properties.filter((h) => h.active).length],
        ["Bookings", total],
        ["Pending requests", count("REQUESTED")],
      ]) +
      block(
        title(
          "Today · " + short(summary.today),
          jump("queue", "Open action queue →"),
        ) +
          `<div class="priorities">${["REQUESTED", "RESERVED", "PENDING"].map((s, i) => control("queueStatus", count(s) + "  ·  " + ["Awaiting approval", "Payment holds", "Pending"][i] + "  →", s)).join("")}</div>`,
      ) +
      block(
        title("Availability this week", jump("calendar", "Manage calendar →")) +
          matrix(slots, date(0), 7, true),
      ) +
      (summary.applications
        ? `<div class="callout row"><b>${summary.applications} hosting application${summary.applications === 1 ? "" : "s"} awaiting review</b>${control("applications", "Review applications")}</div>`
        : "") +
      `<div class="split">${plot(summary)}${block(
        title("Booking status") +
          statusNames
            .slice(0, 4)
            .map(
              (s) =>
                `<div class="distribution"><span>${s.toLowerCase()}</span><progress max="${total || 1}" value="${count(s)}"></progress><b>${count(s)}</b></div>`,
            )
            .join(""),
      )}</div>` +
      block(
        title("Recent reservations", jump("reservations", "View all →")) +
          table(
            ["Listing & guest", "Dates", "Status", "Total", ""],
            latest.items.slice(0, 5).map(ledgerRow),
            "New bookings will appear here.",
          ),
      )
    );
  }
  function guestTable(list) {
    return table(
      ["Stay", "Dates", "Status", "Total", ""],
      list.map((b) => [
        `<b>${esc(b.hotelName)}</b><small>${esc(b.roomType)} · #${b.id}</small>`,
        short(b.checkInDate) + " – " + short(b.checkOutDate),
        badge(b.status),
        money(b.totalPrice),
        control("trip", "Details", b.id),
      ]),
      "No stays yet. Explore available properties to plan a trip.",
    );
  }
  function hosting() {
    return block(
      title("Host on Roam") +
        (me.hostingRequestedAt
          ? `<p>Application sent ${stamp(me.hostingRequestedAt)}. An administrator will review your request.</p>`
          : `<p>${me.hostingDeclinedAt ? "Your last application was declined. You can reapply. " : ""}Request access to list properties, set rates and manage reservations.</p><br>${control("apply", "Request host access", "", "primary")}`),
    );
  }
  const shiftDay = (start, n) => {
    const d = new Date(start + "T12:00Z");
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  };
  const sum = (items, key) => items.reduce((v, i) => v + i[key], 0);
  function matrix(slots, start, days, preview = false) {
    const dates = Array.from({ length: days }, (_, i) => shiftDay(start, i));
    const groups = new Map();
    for (const slot of slots) {
      if (!groups.has(slot.roomId)) groups.set(slot.roomId, new Map());
      groups.get(slot.roomId).set(slot.date, slot);
    }
    const rows = [...groups.values()]
      .slice(0, preview ? 4 : undefined)
      .map((group) => {
        const first = group.values().next().value;
        return [
          `<b>${esc(first.room)}</b><small>${esc(first.hotel)}</small>${preview ? "" : control("selectRow", "Select row", first.roomId, "plain")}`,
          ...dates.map((d) => {
            const s = group.get(d);
            if (!s) return "—";
            const free = s.total - s.reserved;
            const label = s.closed
              ? "Closed"
              : free === 0
                ? "Full"
                : free + " / " + s.total;
            const text = `${label}<small>${money(s.rate)}</small>`;
            const cls =
              "slot " +
              (s.closed ? "off" : free === 0 ? "full" : free <= 2 ? "low" : "");
            return preview || s.date < date(0)
              ? `<div class="${cls}">${text}</div>`
              : `<button class="${cls}" data-work="slot" data-key="${s.id}" data-room="${s.roomId}" data-version="${s.version}" aria-label="${esc(s.hotel)} ${esc(s.room)} ${s.date} ${label}" aria-pressed="false">${text}</button>`;
          }),
        ];
      });
    return `<div class="matrix">${table(["Room type", ...dates.map(short)], rows, "No inventory for these dates.")}</div>`;
  }
  async function calendar() {
    const start = filter.start || date(0),
      days = Number(filter.days || 7);
    const [slots, properties] = await Promise.all([
      api(
        ops +
          "calendar?" +
          new URLSearchParams({
            start,
            days,
            ...(filter.hotel ? { hotel: filter.hotel } : {}),
          }),
      ),
      api(admin),
    ]);
    return block(
      filters(
        `<input type="date" required aria-label="Starting date" name="start" value="${esc(start)}"><select name="days" aria-label="Period">${[7, 14, 28].map((n) => `<option value="${n}" ${days === n ? "selected" : ""}>${n} days</option>`).join("")}</select>` +
          pick(
            "hotel",
            "All properties",
            properties.map((h) => [h.id, h.name]),
          ),
      ) +
        `<div class="batch"><strong id="selectedCount" aria-live="polite">0 selected</strong>${control("bulk", "Open sales", "open")}${control("bulk", "Close sales", "close")}${control("clearSlots", "Clear", "", "plain")}</div>` +
        matrix(slots, start, days) +
        "<small>Available / total rooms and nightly inventory rate in USD. Select dates or entire rows. Past dates are read-only.</small>",
    );
  }
  function selected() {
    return [...root.querySelectorAll("button.slot[aria-pressed=true]")];
  }
  function toggleSlots(list, state) {
    list.forEach((b) => b.setAttribute("aria-pressed", state));
    $("#selectedCount").textContent = selected().length + " selected";
  }
  async function performanceReport() {
    const start = filter.start || date(-29),
      days = Number(filter.days || 30);
    const range = new URLSearchParams({ start, days });
    const { properties: rows, daily: slots } = await api(
      ops + "performance?" + range,
    );
    const capacity = sum(slots, "capacity"),
      reserved = sum(slots, "reserved"),
      value = sum(rows, "amount");
    return (
      block(
        filters(
          `<input name="start" type="date" required aria-label="Start date" value="${esc(start)}"><select name="days" aria-label="Period">${[7, 14, 30].map((n) => `<option value="${n}" ${days === n ? "selected" : ""}>${n} days</option>`).join("")}</select>`,
        ) +
          title(
            short(start) + " – " + short(shiftDay(start, days - 1)),
            control("reportCSV", "Export CSV"),
          ),
      ) +
      stats([
        ["Confirmed value", money(value)],
        ["Arrivals", sum(rows, "arrivals")],
        ["Arrival room nights", sum(rows, "nights")],
        [
          "Capacity reserved",
          slots.length === days && capacity
            ? ((reserved * 100) / capacity).toFixed(1) + "%"
            : "—",
        ],
      ]) +
      block(
        title("Confirmed arrivals by property") +
          `<div id="reportRows">${table(
            ["Property", "Bookings", "Room nights", "Booking value", "Share"],
            rows.map((r) => [
              esc(r.propertyName),
              r.arrivals,
              r.nights,
              money(r.amount),
              `<progress max="${value || 1}" value="${r.amount}"></progress>`,
            ]),
            "No confirmed arrivals in this period.",
          )}</div><small>Full booking totals for confirmed stays starting in this period, including fees and taxes. Room nights include the entire stay. Capacity reserved includes payment holds and is shown only when every day has inventory.</small>`,
      ) +
      block(
        title(
          "Daily capacity",
          esc(slots.length + " of " + days + " days recorded"),
        ) +
          `<div class="usage">${Array.from({ length: days }, (_, i) => {
            const d = shiftDay(start, i),
              group = slots.find((s) => s.night === d),
              cap = group?.capacity || 0,
              used = group?.reserved || 0,
              closed = group?.blocked || 0;
            if (!group)
              return `<div title="${d} · No inventory recorded"><div class="missing"></div><small>${days > 14 && i % 5 ? "" : d.slice(-2)}</small></div>`;
            return `<div title="${d} · ${used} reserved · ${closed} closed · ${cap} total"><div style="height:${cap ? 100 : 0}%"><i style="height:${(100 * used) / (cap || 1)}%"></i><i style="height:${(100 * closed) / (cap || 1)}%"></i></div><small>${days > 14 && i % 5 ? "" : d.slice(-2)}</small></div>`;
          }).join(
            "",
          )}</div><small>Dark green · reserved including holds &nbsp; / &nbsp; Gold · closed unsold rooms &nbsp; / &nbsp; Mint · available &nbsp; / &nbsp; Striped · no inventory recorded</small>`,
      )
    );
  }
  async function content() {
    switch (page) {
      case "profile":
        return profile();
      case "notifications":
        return notifications();
      case "calendar":
        return calendar();
      case "reports":
        return performanceReport();
      case "queue":
        return queue();
      case "overview":
        return overview();
      case "hosting":
        return hosting();
      case "itinerary":
        return block(
          title("Trip history", btn("home", "Find a stay")) +
            guestTable(await api("bookings/my-bookings")),
        );
      case "messages": {
        const chats = await api("conversations");
        return block(
          title("Conversations") +
            table(
              ["Property", "Last message", "Unread", ""],
              chats.map((c) => [
                esc(c.hotelName),
                esc(c.lastMessageContent?.slice(0, 64)),
                c.unreadCount,
                btn("thread", "Open", c.id),
              ]),
              "Start a conversation from a booking.",
            ),
        );
      }
      case "properties": {
        const list = await api(admin);
        return block(
          title(
            "Property portfolio",
            btn("new", "Add property", "", "primary"),
          ) +
            table(
              ["Property", "City", "Booking", "Visibility", "Actions"],
              list.map((h) => [
                `<div class="listing">${photo(h.photos?.[0])}<b>${esc(h.name)}</b></div>`,
                esc(h.city),
                h.instantBookable ? "Instant" : "Approval",
                badge(h.active ? "Published" : "Draft"),
                `<div class="actions">${btn("manage", "Manage", h.id)}${control(h.active ? "deactivate" : "activate", h.active ? "Unlist" : "Publish", h.id)}</div>`,
              ]),
              "Add your first property, create a room and publish the listing.",
            ),
        );
      }
      case "reservations": {
        const [r, list] = await Promise.all([
          api(ops + "reservations?" + params()),
          api(admin),
        ]);
        return block(
          filters(
            field("term", "Guest or property") +
              pick(
                "status",
                "All statuses",
                statusNames.map((x) => [x, x.toLowerCase()]),
              ) +
              pick(
                "hotel",
                "All properties",
                list.map((h) => [h.id, h.name]),
              ),
          ) +
            table(
              ["Listing & guest", "Dates", "Status", "Total", ""],
              r.items.map(ledgerRow),
            ) +
            pager(r),
        );
      }
      case "accounts":
        return directory();
      case "payouts": {
        const list = await api(
          role === "Admin" ? "admin/payouts" : "admin/payouts/my-payouts",
        );
        const sum = (s) =>
          money(
            list
              .filter((p) => p.status === s)
              .reduce((a, b) => a + b.amount, 0),
          );
        return (
          stats([
            ["Pending escrow", sum("PENDING_ESCROW")],
            ["Released", sum("RELEASED")],
            ["Payout records", list.length],
          ]) +
          block(
            title(
              "Payout history",
              role === "Admin" ? control("sweep", "Release due payouts") : "",
            ) +
              table(
                ["Booking", "Host", "Scheduled", "Amount", "Status", ""],
                list.map((p) => [
                  "#" + p.bookingId,
                  esc(p.hostName),
                  p.releaseDate,
                  money(p.amount),
                  badge(p.status),
                  role === "Admin" && p.status === "PENDING_ESCROW"
                    ? control("payout", "Release", p.id)
                    : "",
                ]),
                "Confirmed reservations generate payout records.",
              ),
          )
        );
      }
      case "audit": {
        const r = await api(ops + "audit?" + params());
        activity = r.items;
        const types = [
          "Access",
          "Database",
          "Auth",
          "Booking",
          "Payment",
          "Hotel",
          "Room",
          "Inventory",
          "Review",
          "User",
          "Payout",
          "Message",
          "Wishlist",
          "ReservationExpiry",
        ];
        return block(
          title(
            "Database & API activity",
            control("export", "Export page as CSV"),
          ) +
            filters(
              pick(
                "category",
                "All categories",
                types.map((x) => [x, x]),
              ) +
                field("actor", "Account ID", "number") +
                field("requestId", "Request ID") +
                pick("errors", "All outcomes", [["true", "Errors only"]]),
            ) +
            table(
              ["Local time", "Actor", "Action", "Result", "Duration", ""],
              r.items.map((a) => [
                stamp(a.occurredAt),
                a.actorId
                  ? "#" + a.actorId
                  : a.category === "Database"
                    ? "System / public"
                    : "Anonymous",
                `<b>${esc(words(a.action))}</b><small>${esc(a.category === "Database" ? a.resource : a.category)}</small>`,
                a.category === "Database"
                  ? badge("Committed")
                  : badge(String(a.status)),
                a.category === "Database" ||
                (a.category === "Access" && a.status === 200)
                  ? "—"
                  : a.durationMs + " ms",
                control("entry", "Inspect", a.id),
              ]),
            ) +
            pager(r),
        );
      }
      case "database": {
        const db = await api(ops + "database");
        return (
          stats([
            ["Engine", db.engine],
            ["Storage", db.storage],
            ["Connection", db.connected ? "Healthy" : "Unavailable"],
            ["Audit events", db.rows["Audit events"]],
          ]) +
          `<div class="split">${block(
            title("Stored records") +
              table(
                ["Data", "Rows"],
                Object.entries(db.rows)
                  .sort()
                  .map(([k, v]) => [esc(k), v]),
              ),
          )}
 ${block(
   title("Since server start") +
     (Object.keys(db.sinceStartup).length
       ? table(
           ["Hibernate metric", "Count"],
           Object.entries(db.sinceStartup)
             .sort()
             .map(([k, v]) => [esc(k), v]),
         )
       : empty("Hibernate statistics are disabled in this profile.")) +
     "<br>" +
     control("changes", "View database changes →", "", "plain"),
 )}</div>`
        );
      }
    }
  }

  function words(s) {
    return s
      .replace(/([a-z])([A-Z])/g, "$1 $2")
      .replace(/^./, (c) => c.toUpperCase());
  }
  const initials = (s) =>
    esc(
      s
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((x) => x[0])
        .join("")
        .toUpperCase(),
    );
  const avatar = (u) =>
    `<span class="portrait ${roleOf(u)}">${initials(u.name)}</span>`;
  const rolePill = (u) =>
    `<span class="rolePill ${roleOf(u)}">${icon({ Guest: "itinerary", Host: "properties", Admin: "shield" }[roleOf(u)])}${roleOf(u)}</span>`;
  let rowCount = 25;
  const accountScopes = ["All", "Guest", "Host", "Admin", "Pending"];
  const queueScopes = ["REQUESTED", "RESERVED", "PENDING"];
  const scopes = () =>
    page === "accounts" ? accountScopes : page === "queue" ? queueScopes : [];
  function choices() {
    const selected =
      page === "accounts"
        ? filter.pending === "true"
          ? "Pending"
          : filter.role || "All"
        : filter.status || "REQUESTED";
    return scopes()
      .map(
        (key, i) =>
          `<button type="button" data-work="${page === "queue" ? "queueStatus" : "scope"}" data-key="${key}" aria-pressed="${selected === key}">${(page === "accounts" ? ["All members", "Guests", "Hosts", "Admins", "Hosting requests"] : ["Host approval", "Payment holds", "Pending"])[i]}</button>`,
      )
      .join("");
  }
  const tool = (task, mark, label, key = "") =>
    `<button type="button" data-work="${task}" data-key="${key}" title="${label}" aria-label="${label}">${icon(mark)}</button>`;
  function shell(tabs, html) {
    const groups = [
      ["", ["overview"]],
      [
        "Operations",
        ["queue", "reservations", "calendar", "properties", "messages"],
      ],
      ["Management", ["accounts", "audit", "database"]],
      ["Finance", ["reports", "payouts"]],
      ["Personal", ["itinerary", "hosting", "notifications", "profile"]],
    ];
    const menu = groups
      .map(([label, ids]) => {
        const items = ids
          .filter((k) => tabs.includes(k))
          .map(
            (k) =>
              `<button data-work="go" data-key="${k}" ${page === k ? 'aria-current="page"' : ""}>${icon(k)}${titles[k]}${k === "notifications" ? "<b data-count hidden></b>" : ""}</button>${k === page && scopes().length ? `<div class="branch">${choices()}</div>` : ""}`,
          )
          .join("");
        return items
          ? `<section>${label ? `<h4>${label}</h4>` : ""}${items}</section>`
          : "";
      })
      .join("");
    const label = { Admin: "Administration", Host: "Hosting", Guest: "Travel" }[
      role
    ];
    const shortcuts = [
      "overview",
      "notifications",
      "accounts",
      "properties",
      "calendar",
      "reservations",
      "reports",
      "messages",
      "itinerary",
    ].filter((k) => tabs.includes(k));
    const rail = shortcuts
      .map((k) =>
        k === "notifications" ? bell() : tool("go", k, titles[k], k),
      )
      .join("");
    return `<div class="rail"><a href="/" title="Roam home">${$(".logo svg").outerHTML}</a><button data-work="go" data-key="profile" title="${esc(me.name)}" class="initials">${initials(me.name)}</button><hr>${rail}<div class="stretch"></div>${tool("jump", "search", "Jump to a page")}${tool("go", "profile", "My profile", "profile")}${tool("logout", "logout", "Sign out")}</div>
 <div class="frame">
 <aside><div class="navhead"><strong>${label}</strong>${tool("jump", "search", "Search pages")}${tool("collapse", "panels", "Hide navigation")}</div><div class="menu">${menu}</div>
 <div class="footnav"><button data-act="home">${icon("compass")}Explore stays</button><button data-act="logout">${icon("logout")}Sign out</button></div></aside>
 <div class="studio">
 <div class="mast"><button id="navToggle" data-work="toggleMenu" aria-label="Toggle menu">${icon("lines")}</button>${icon(page)}<h2>${titles[page]}</h2><span>${role} workspace · updated ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
 <div class="actions"><span class="connection">Checking</span>${tool("refresh", "reload", "Refresh")}${bell()}<button class="me" data-work="go" data-key="profile" aria-label="My profile">${avatar(me)}</button></div></div>
 <div class="desk-body">${html}</div></div></div>
 <div class="utilities"><button class="orb" data-work="jump" aria-label="Quick navigation"></button><button data-work="jump">Quick jump</button><kbd>Ctrl K</kbd><div class="stretch"></div>${tool("go", "messages", "Messages", "messages")}${tool("refresh", "reload", "Refresh")}${tool("help", "help", "Keyboard shortcuts")}</div>`;
  }
  function listFooter(r) {
    return `<div class="listFooter"><div class="sizes">Rows ${[25, 50, 100].map((n) => `<button data-work="size" data-key="${n}" aria-pressed="${rowCount === n}">${n}</button>`).join("")}</div>
 ${r.pages > 1 ? pager(r) : ""}<span><kbd>J</kbd> <kbd>K</kbd> move &nbsp; <kbd>↵</kbd> open</span></div>`;
  }
  function band(name, count, note, more = "") {
    return `<div class="band"><strong>${esc(name)}</strong><span>${count}</span><small>${esc(note)}</small>${more}</div>`;
  }
  async function queue() {
    const state = filter.status || "REQUESTED";
    const [r, summary] = await Promise.all([
      api(
        ops +
          "reservations?" +
          new URLSearchParams({
            status: state,
            page: filter.page || 0,
            size: rowCount,
          }),
      ),
      api(ops + "overview"),
    ]);
    const names = ["Awaiting approval", "Payment holds", "Pending"];
    const totals = queueScopes.map(
      (k) => summary.totals.find((t) => t.state === k)?.quantity || 0,
    );
    const i = queueScopes.indexOf(state);
    return `<div class="scope">${choices()}</div>${band(names[i], r.total, ["Review guest requests before accepting.", "Guests can complete payment during the hold.", "Review unresolved reservations."][i], control("go", "All reservations", "reservations", "primary"))}
 <div class="lines">${r.items.map((b) => `<button class="record" data-work="detail" data-key="${b.id}"><span class="person"><i>${initials(b.guest)}</i><span><b>${esc(b.guest)}</b><small>Booking #${b.id}</small></span></span><span>${badge(b.status)}<small>${b.rooms} room${b.rooms === 1 ? "" : "s"}</small></span><span>${esc(b.hotel)}<small>${esc(b.room)}</small></span><span>${money(b.amount)}<small>${short(b.checkIn)} – ${short(b.checkOut)}</small></span></button>`).join("") || empty("No reservations need attention in this group.")}</div>
 ${queueScopes.map((key, j) => (i === j ? "" : band(names[j], totals[j], "", control("queueStatus", "View →", key, "plain")))).join("")}${listFooter(r)}`;
  }
  async function directory() {
    const [r, pending] = await Promise.all([
      api(
        "admin/accounts?" + new URLSearchParams({ ...filter, size: rowCount }),
      ),
      api("admin/accounts?pending=true&size=1"),
    ]);
    const waiting = filter.pending === "true";
    return `<div class="scope">${choices()}</div>
 <div class="directoryTop"><form><label>${icon("search")}${field("term", "Search name or email")}</label>${waiting ? '<input type="hidden" name="pending" value="true">' : `<input type="hidden" name="role" value="${esc(filter.role || "All")}">`}<button>Search</button>${filter.term ? control("reset", "Clear") : ""}</form></div>
 ${!waiting ? band("Hosting requests", pending.total, "Applications awaiting review", control("applications", "Review requests", "", "primary")) : ""}
 ${band(waiting ? "Awaiting review" : "Member directory", r.total, filter.term ? "Filtered by name or email" : "")}
 <div class="lines">${
   r.items
     .map(
       (u) => `<div class="record">
 <button class="member person" data-work="member" data-key="${u.id}">${avatar(u)}<span><b>${esc(u.name)}</b><small>${esc(u.email)}</small></span></button>
 <span>${rolePill(u)}<small>Account #${u.id}</small></span>
 <span>${u.hostingRequestedAt ? "Hosting requested " + stamp(u.hostingRequestedAt) : { Guest: "Can book stays and contact hosts.", Host: "Manages listings and reservations.", Admin: "Manages platform access and operations." }[roleOf(u)]}<small>Joined ${new Date(u.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</small></span>
 <span>${memberActions(u)}</span></div>`,
     )
     .join("") ||
   empty(
     waiting ? "No matching applications." : "No members match this search.",
   )
 }</div>${listFooter(r)}`;
  }
  document.addEventListener("keydown", (e) => {
    if (
      root.hidden ||
      dialog.open ||
      e.ctrlKey ||
      e.metaKey ||
      e.altKey ||
      e.target.closest("input,textarea,select,[contenteditable]")
    )
      return;
    if (!["j", "k"].includes(e.key)) return;
    const rows = [...root.querySelectorAll(".lines .member,button.record")];
    if (!rows.length) return;
    e.preventDefault();
    const i = rows.indexOf(document.activeElement);
    rows[
      i < 0
        ? 0
        : Math.min(rows.length - 1, Math.max(0, i + (e.key === "j" ? 1 : -1)))
    ].focus();
  });
  function palette() {
    const buttons = [...root.querySelectorAll(".menu [data-work=go]")];
    show(
      "Jump to",
      `<input id="lookup" placeholder="Search dashboard pages" aria-label="Search dashboard pages"><div class="shortcuts">${buttons.map((b) => `<button data-work="shortcut" data-key="${b.dataset.key}">${icon(b.dataset.key)}${titles[b.dataset.key]}</button>`).join("")}</div>`,
    );
    const field = $("#lookup");
    field.focus();
    field.oninput = () =>
      document
        .querySelectorAll(".shortcuts button")
        .forEach(
          (b) =>
            (b.hidden = !b.textContent
              .toLowerCase()
              .includes(field.value.toLowerCase())),
        );
    field.onkeydown = (e) => {
      if (e.key === "Enter") $(".shortcuts button:not([hidden])")?.click();
    };
  }
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") root.classList.remove("expanded");
    if (
      !root.hidden &&
      !dialog.open &&
      (e.ctrlKey || e.metaKey) &&
      e.key.toLowerCase() === "k"
    ) {
      e.preventDefault();
      palette();
    }
  });
  function activityMix(rows) {
    const colors = [
      "#5147d8",
      "#43bfa5",
      "#f0ae47",
      "#8095ff",
      "#db728d",
      "#9ca6ba",
    ];
    const total = sum(rows, "events");
    const top = rows.slice(0, 5);
    if (rows.length > 5)
      top.push({ category: "Other", events: sum(rows.slice(5), "events") });
    let offset = 0;
    const stops = top.map((r, i) => {
      let start = offset;
      offset += (100 * r.events) / total;
      return `${colors[i]} ${start}% ${offset}%`;
    });
    return block(
      title("Activity by type", "<small>Last 7 days</small>") +
        (total
          ? `<div class="mix"><div class="ring" style="background:conic-gradient(${stops.join(",")})"><div><b>${total.toLocaleString()}</b><small>Events</small></div></div><div>${top.map((r, i) => `<div><i style="background:${colors[i]}"></i>${esc(r.category)}<b>${r.events}</b></div>`).join("")}</div></div>`
          : empty("No events recorded in the past week.")),
    );
  }
  function memberActions(u) {
    if (roleOf(u) === "Admin")
      return `<span class="locked">${icon("lock")} Protected</span>`;
    if (roleOf(u) === "Host") return control("REVOKE", "Revoke hosting", u.id);
    if (u.hostingRequestedAt)
      return `<div class="actions">${control("GRANT", "Approve", u.id, "primary")}${control("DECLINE", "Decline", u.id)}</div>`;
    return control("GRANT", "Grant hosting", u.id);
  }
  function leave() {
    version++;
    root.hidden = true;
    root.replaceChildren();
    $("main").hidden = false;
    confirmAction = null;
    if (location.hash.startsWith("#dashboard"))
      history.replaceState(null, "", "/");
    page = "overview";
    filter = {};
    activity = [];
  }
  async function open(tab = "overview", options = {}) {
    if (!user) return;
    const seq = ++version;
    const account = await api("workspace/me");
    if (seq !== version || user?.id !== account.id) return;
    me = account;
    role = roleOf(me);
    auth({ ...user, name: me.name, roles: me.roles });
    const tabs =
      role === "Guest"
        ? ["overview", "itinerary", "messages", "hosting"]
        : [
            "overview",
            "queue",
            "calendar",
            "reports",
            "reservations",
            "properties",
            "payouts",
            "messages",
            ...(role === "Admin" ? ["accounts", "audit", "database"] : []),
            "itinerary",
          ];
    tabs.push("notifications", "profile");
    page = tabs.includes(tab) ? tab : "overview";
    filter = tab === page ? options : {};
    let html;
    try {
      html = await content();
    } catch (e) {
      if (seq !== version) return;
      html = empty(e.message);
    }
    if (seq !== version || !user) return;
    $("main").hidden = true;
    root.hidden = false;
    history.replaceState(null, "", "#dashboard/" + page);
    document
      .querySelectorAll("nav button")
      .forEach((b) => b.classList.toggle("active", b.dataset.act === "desk"));
    root.dataset.role = role;
    root.dataset.page = page;
    root.classList.remove("expanded");
    const asideScroll = root.querySelector("aside")?.scrollTop || 0;
    root.innerHTML = shell(tabs, html);
    root.querySelector("aside").scrollTop = asideScroll;
    const current = root.querySelector(".menu [aria-current]");
    if (
      current &&
      current.getBoundingClientRect().bottom >
        root.getBoundingClientRect().bottom
    )
      current.scrollIntoView({ block: "nearest" });
    root
      .querySelector('.rail [data-key="' + page + '"]')
      ?.classList.add("current");
    paintCount(user.id === lastAccount ? unread : 0);
    syncInbox();
    window.scrollTo(0, 0);
  }
  function confirm(titleText, detail, label, fn) {
    confirmAction = fn;
    show(
      titleText,
      `<p>${esc(detail)}</p>${control("confirm", label, "", "primary")}${btn("close", "Back")}`,
    );
  }
  function csv(
    records = activity,
    keys = [
      "id",
      "occurredAt",
      "actorId",
      "category",
      "action",
      "resource",
      "status",
      "durationMs",
      "requestId",
    ],
    name = "audit",
  ) {
    const cell = (value) => {
      const s = String(value ?? "");
      return (
        '"' + (/^\s*[=+@-]/.test(s) ? "'" : "") + s.replaceAll('"', '""') + '"'
      );
    };
    const rows = [
      keys.join(","),
      ...records.map((e) => keys.map((k) => cell(e[k])).join(",")),
    ];
    const a = document.createElement("a");
    a.download = "roam-" + name + "-" + date(0) + ".csv";
    a.href = URL.createObjectURL(
      new Blob([rows.join("\r\n")], { type: "text/csv" }),
    );
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  async function handle(task, key) {
    const id = Number(key);
    const refresh = () => open(page, filter);
    switch (task) {
      case "queueStatus":
        return open("queue", { status: key });
      case "clearSlots":
        return toggleSlots(selected(), false);
      case "slot":
      case "selectRow": {
        const list = [
          ...root.querySelectorAll(
            task === "slot"
              ? `button.slot[data-key="${id}"]`
              : `button.slot[data-room="${id}"]`,
          ),
        ];
        return toggleSlots(
          list,
          list.some((b) => b.getAttribute("aria-pressed") !== "true"),
        );
      }
      case "bulk": {
        const slots = selected().map((b) => ({
          id: Number(b.dataset.key),
          version: Number(b.dataset.version),
        }));
        if (!slots.length || slots.length > 100)
          return say("Select between 1 and 100 dates.");
        const closed = key === "close";
        return confirm(
          (closed ? "Close" : "Open") +
            " sales for " +
            slots.length +
            " room dates?",
          "Existing bookings and payment holds will stay in place.",
          "Apply changes",
          () => api(ops + "calendar", "PATCH", { slots, closed }),
        );
      }
      case "reportCSV": {
        const rows = [...root.querySelectorAll("#reportRows tbody tr")].map(
          (tr) =>
            Object.fromEntries(
              [
                "Property",
                "Bookings",
                "Room nights",
                "Booking value (USD)",
              ].map((k, i) => [k, tr.cells[i].textContent]),
            ),
        );
        if (!rows.length) return say("No confirmed arrivals to export.");
        return csv(
          rows,
          Object.keys(rows[0]),
          "performance-" + (filter.start || date(-29)),
        );
      }
      case "size":
        rowCount = Number(key);
        return open(page, { ...filter, page: 0 });
      case "collapse":
        root.classList.toggle("collapsed");
        return;
      case "help":
        return show(
          "Keyboard shortcuts",
          line("Jump to a page", "Ctrl / ⌘ + K") +
            line("Next or previous row", "J / K") +
            line("Open focused row", "Enter") +
            line("Close dialog", "Esc"),
        );
      case "logout":
        return action("logout");
      case "scope":
        return open("accounts", {
          term: filter.term || "",
          ...(key === "Pending" ? { pending: "true" } : { role: key }),
        });
      case "toggleMenu":
        if (matchMedia("(max-width: 880px)").matches)
          root.classList.toggle("expanded");
        else root.classList.remove("collapsed");
        return;
      case "jump":
        return palette();
      case "shortcut":
        page = key;
        filter = {};
        dialog.close();
        return;
      case "member": {
        const p = await api("admin/accounts/" + id),
          u = p.account;
        return show(
          "Member profile",
          `<div class="memberPanel"><div class="memberCover">${avatar(u)}</div><h3>${esc(u.name)}</h3><p>${esc(u.email)}</p>${rolePill(u)}
 <hr>${line("Account ID", "#" + u.id)}${line("Joined", u.createdAt.slice(0, 10))}${line("Location", [p.city, p.country].filter(Boolean).join(", ") || "—")}${line("Occupation", p.occupation || "—")}${line("Languages", p.languages || "—")}<hr><h4>About</h4><p>${esc(p.bio || "No bio provided.")}</p><hr><div class="row"><b>Host access</b>${memberActions(u)}</div></div>`,
        );
      }
      case "unread":
        return open("notifications", { unread: "true" });
      case "markAll":
        await api("notifications/read-all", "POST");
        return open("notifications");
      case "follow":
      case "seen":
      case "unsee": {
        const [item, dest] = key.split("-");
        await api(
          "notifications/" + item + "?read=" + (task !== "unsee"),
          "PATCH",
        );
        return task === "follow"
          ? open(dest)
          : open("notifications", {
              ...filter,
              page: filter.unread ? 0 : filter.page || 0,
            });
      }
      case "go":
        return open(key);
      case "page":
        return open(page, { ...filter, page: key });
      case "changes":
        return open("audit", { category: "Database" });
      case "applications":
        return open("accounts", { pending: "true" });
      case "reset":
        return open(page);
      case "refresh":
        return refresh();
      case "confirm": {
        const fn = confirmAction;
        if (!fn) return;
        await fn();
        confirmAction = null;
        dialog.close();
        say("Changes saved.");
        return;
      }
      case "apply":
        return confirm(
          "Request hosting access?",
          "An administrator will review your account. Track the decision here.",
          "Send request",
          () => api("workspace/hosting-request", "POST"),
        );
      case "GRANT":
      case "DECLINE":
      case "REVOKE": {
        const label = {
          GRANT: "Grant hosting",
          DECLINE: "Decline request",
          REVOKE: "Revoke hosting",
        }[task];
        return confirm(
          label + "?",
          label +
            " for account #" +
            id +
            ". The change applies on the next request.",
          label,
          () => api("admin/accounts/" + id + "/hosting/" + task, "POST"),
        );
      }
      case "activate":
      case "deactivate": {
        const label = task === "activate" ? "Publish" : "Unlist";
        return confirm(
          label + " property #" + id + "?",
          "This changes visibility in guest searches.",
          label,
          async () => {
            await api(admin + "/" + task + "/" + id, "PATCH");
            await search(query);
          },
        );
      }
      case "sweep":
        return confirm(
          "Release due payouts?",
          "This updates all due escrow records in the simulated payment ledger.",
          "Release due payouts",
          () => api("admin/payouts/sweep", "POST"),
        );
      case "payout":
        return confirm(
          "Release payout #" + id + "?",
          "This immediately marks this simulated payout as released, even before its due date.",
          "Release now",
          () => api("admin/payouts/" + id + "/release", "POST"),
        );
      case "export":
        return csv();
      case "trace":
        if (!dialog.open) return open("audit", { requestId: key });
        filter = { requestId: key };
        dialog.close();
        return;
      case "entry": {
        const a = activity.find((e) => e.id === id);
        return show(
          "Event #" + id,
          `<div class="box">${line("Time", stamp(a.occurredAt))}${line("Account", a.actorId ? "#" + a.actorId : a.category === "Database" ? "System / public" : "Anonymous")}${line("Action", words(a.action))}${a.category === "Database" ? line("Change", "Committed") : line("HTTP status", a.status)}<small>Resource</small><code>${esc(a.resource)}</code><small>Request ID</small><code>${esc(a.requestId)}</code></div>${control("trace", "View related events", a.requestId, "primary")}`,
        );
      }
      case "trip":
      case "detail": {
        const b = await api("bookings/" + id);
        const guest = task === "trip";
        const key = b.hotelId + "-" + id;
        return show(
          "Booking #" + id,
          `<h3>${esc(b.hotelName)}</h3><p>${esc(b.roomType)} · ${b.roomsCount} room(s)<br>${b.checkInDate} — ${b.checkOutDate}</p>
 <div class="box">${line("Guest", b.userName)}${line("Status", b.status)}${line("Accommodation", money(b.nightlyTotal))}${line("Cleaning", money(b.cleaningFee))}${line("Discount", money(-b.discountAmount))}${line("Service fee", money(b.serviceFee))}${line("Tax", money(b.taxAmount))}${line("Total", money(b.totalPrice))}</div>
 ${guest && b.status === "RESERVED" ? btn("checkout", "Complete payment", id, "primary") : ""}
 ${guest && b.status !== "CANCELLED" && b.checkInDate >= date(0) ? btn("cancel", "Cancel trip", id) : ""}
 ${guest && b.status === "CONFIRMED" && b.checkOutDate <= date(0) ? btn("review", "Review stay", id) : ""}
 ${guest || role === "Host" ? btn("message", guest ? "Message host" : "Message guest", id) : ""}
 ${!guest && b.status === "REQUESTED" ? btn("accept", "Accept request", key, "primary") + btn("reject", "Reject request", key) : ""}`,
        );
      }
    }
  }
  document.addEventListener("click", (e) => {
    const button = e.target.closest("[data-work]");
    if (button)
      guard(() => handle(button.dataset.work, button.dataset.key), button);
  });
  root.addEventListener("click", (e) => {
    if (!e.target.closest("aside,#navToggle"))
      root.classList.remove("expanded");
  });
  root.addEventListener("submit", (e) => {
    e.preventDefault();
    if (e.target.id === "personal")
      return guard(async () => {
        const updated = await api("users/profile", "PUT", data(e.target));
        auth({ ...user, name: updated.name });
        await open("profile");
        say("Profile saved.");
      }, e.submitter);
    guard(() => open(page, data(e.target)), e.submitter);
  });
  dialog.addEventListener("close", () => {
    if (!root.hidden && user) guard(() => open(page, filter));
  });
  if (user && location.hash.startsWith("#dashboard/"))
    guard(() => open(location.hash.split("/")[1]));
  return { open, leave };
})();
