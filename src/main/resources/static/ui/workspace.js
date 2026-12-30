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
    `<div class="figures">${items.map(([name, value]) => `<div><small>${esc(name)}</small><strong>${esc(value)}</strong></div>`).join("")}</div>`;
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
  async function overview() {
    if (role === "Guest") {
      const [trips, likes, threads] = await Promise.all([
        api("bookings/my-bookings"),
        api("wishlists"),
        api("conversations"),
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
        hosting()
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
      case "calendar":
        return calendar();
      case "reports":
        return performanceReport();
      case "queue": {
        const state = filter.status || "REQUESTED";
        const r = await api(
          ops +
            "reservations?" +
            new URLSearchParams({ status: state, page: filter.page || 0 }),
        );
        return block(
          title("Follow-up needed") +
            `<div class="batch">${["REQUESTED", "RESERVED", "PENDING"].map((s, i) => control("queueStatus", ["Host approval", "Payment holds", "Pending"][i], s, s === state ? "primary" : "")).join("")}</div>` +
            table(
              ["Listing & guest", "Dates", "Status", "Total", ""],
              r.items.map(ledgerRow),
              "You're all caught up here.",
            ) +
            pager(r),
        );
      }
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
      case "accounts": {
        const r = await api("admin/accounts?" + params());
        return block(
          filters(
            field("term", "Name or email") +
              pick("pending", "All accounts", [["true", "Hosting requests"]]),
          ) +
            table(
              ["Account", "Role", "Joined", "Host access"],
              r.items.map((u) => [
                `<b>${esc(u.name)} · #${u.id}</b><small>${esc(u.email)}</small>`,
                badge(roleOf(u)),
                u.createdAt?.slice(0, 10) || "—",
                roleOf(u) === "Admin"
                  ? "Protected"
                  : roleOf(u) === "Host"
                    ? control("REVOKE", "Revoke hosting", u.id)
                    : u.hostingRequestedAt
                      ? `<small>Requested ${stamp(u.hostingRequestedAt)}</small><div class="actions">${control("GRANT", "Approve", u.id, "primary")}${control("DECLINE", "Decline", u.id)}</div>`
                      : control("GRANT", "Grant hosting", u.id),
              ]),
            ) +
            pager(r),
        );
      }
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
    root.innerHTML = `<aside><a class="deskbrand" href="./">roam <small>Workspace</small></a><div class="identity"><span>${esc(me.name.slice(0, 1).toUpperCase())}</span><div><b>${esc(me.name)}</b><small>${role} · #${me.id}</small></div></div>
 <select id="mobile-menu" aria-label="Dashboard section">${tabs.map((t) => `<option value="${t}" ${page === t ? "selected" : ""}>${titles[t]}</option>`).join("")}</select><div class="menu">${tabs.map((t) => `<button type="button" data-work="go" data-key="${t}" ${page === t ? 'aria-current="page"' : ""}>${icon(t)}${titles[t]}</button>`).join("")}</div>
 <button data-act="home">← Explore stays</button><div class="signout">${btn("account", "My profile")}${btn("logout", "Sign out")}</div></aside>
 <div class="desk-body"><div class="row desk-title"><div><small>${role === "Admin" ? "Platform administration" : role === "Host" ? "Host dashboard" : "Guest dashboard"}</small>
 <h2>${page === "overview" && role === "Guest" ? "Hello, " + esc(me.name.split(" ")[0]) : titles[page]}</h2></div>${control("refresh", "↻ Refresh")}</div>${html}</div>`;
    const menu = root.querySelector(".menu");
    const selected = menu.querySelector("[aria-current]");
    if (menu.scrollWidth > menu.clientWidth) {
      menu.scrollLeft = selected.offsetLeft - menu.offsetLeft - 8;
    }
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
  root.addEventListener("change", (e) => {
    if (e.target.id === "mobile-menu") guard(() => open(e.target.value));
  });
  root.addEventListener("submit", (e) => {
    e.preventDefault();
    guard(() => open(page, data(e.target)), e.submitter);
  });
  dialog.addEventListener("close", () => {
    if (!root.hidden && user) guard(() => open(page, filter));
  });
  if (user && location.hash.startsWith("#dashboard/"))
    guard(() => open(location.hash.split("/")[1]));
  return { open, leave };
})();
