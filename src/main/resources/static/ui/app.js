"use strict";
const $ = (s) => document.querySelector(s),
  form = $("#search"),
  fields = form.elements,
  dialog = $("dialog"),
  panel = $("#panel"),
  results = $("#results"),
  notice = $("#notice");
const paths = {
  pin: "M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0 M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
  calendar: "M4 5h16v16H4z M4 10h16M8 3v4m8-4v4",
  people:
    "M3 21v-2a6 5 0 0 1 12 0v2M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M16 4q6 3 0 7m1 4q5 1 4 6",
  search: "M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0 M16 16l6 6",
  heart: "M12 21 3 12C-2 5 7-1 12 6c5-7 14-1 9 6Z",
};
const icon = (name, fill = false) =>
  `<svg aria-hidden="true" viewBox="0 0 24 24" fill="${fill ? "currentColor" : "none"}" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="${paths[name]}"/></svg>`;
document
  .querySelectorAll("[data-icon]")
  .forEach((x) => (x.innerHTML = icon(x.dataset.icon)));
const esc = (s) =>
  String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
const money = (n) =>
  Number(n).toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: Number(n) % 1 ? 2 : 0,
    maximumFractionDigits: 2,
  });
const date = (n) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, 0),
    String(d.getDate()).padStart(2, 0),
  ].join("-");
};
const options = (n, label) =>
  Array.from(
    { length: n },
    (_, i) =>
      `<option value="${i + 1}">${i + 1} ${label}${i ? "s" : ""}</option>`,
  ).join("");
const btn = (a, label, id = "", cls = "") =>
  `<button type="button" class="${cls}" data-act="${a}" data-id="${id}">${esc(label)}</button>`;
const photo = (url) => {
  if (!/^https:\/\//i.test(url)) return "";
  return `<div class="photo"><img alt="" referrerpolicy="no-referrer" src="${esc(url)}${url.startsWith("https://images.unsplash.com/") && !url.includes("?") ? "?w=1000&q=80" : ""}"></div>`;
};
const line = (a, b) =>
  `<div class="row"><span>${esc(a)}</span><b>${esc(b)}</b></div>`;
const data = (f) => Object.fromEntries(new FormData(f));
let user = JSON.parse(sessionStorage.getItem("roam") || "null"),
  saved = [],
  hotels = [],
  query,
  sequence = 0,
  timer,
  afterLogin,
  view = "home";
function auth(u) {
  user = u;
  if (u) sessionStorage.setItem("roam", JSON.stringify(u));
  else {
    sessionStorage.removeItem("roam");
    saved = [];
    const counter = $("header [data-count]");
    if (counter) counter.hidden = true;
  }
  $("#account").textContent = u?.name.split(" ")[0] || "Sign in";
  const bell = $("header .bell");
  if (bell) bell.hidden = !u;
  const desk = $("[data-act=desk]");
  desk.hidden = !u;
  desk.textContent = u?.roles.includes("Admin")
    ? "Admin"
    : u?.roles.includes("Manager")
      ? "Hosting"
      : "Dashboard";
  if (!u && !$("#workspace").hidden) workspace.leave();
}
function show(title, html) {
  panel.innerHTML = `<h2>${esc(title)}</h2>${html}`;
  notice.hidden = true;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}
function say(text) {
  clearTimeout(timer);
  (dialog.open ? dialog : document.body).append(notice);
  notice.textContent = text;
  notice.hidden = false;
  timer = setTimeout(() => (notice.hidden = true), 5000);
}
async function api(url, method = "GET", body) {
  const r = await fetch("/api/v1/" + url, {
    method,
    headers: {
      ...(user ? { Authorization: "Bearer " + user.token } : {}),
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: JSON.stringify(body),
  });
  const value = await r.json().catch(() => null);
  if (!r.ok) {
    if (r.status === 401 && user) {
      if (!$("#workspace").hidden) workspace.leave();
      auth(null);
      dialog.close();
      render();
      throw Error("Please sign in again.");
    }
    throw Error(
      Object.values(value?.validationErrors || {}).join(" ") ||
        value?.message ||
        "Unable to complete request (" + r.status + ").",
    );
  }
  return value;
}
async function guard(fn, target) {
  if (target?.disabled) return;
  if (target) target.disabled = true;
  try {
    await fn();
  } catch (e) {
    say(e.message);
  } finally {
    if (target) target.disabled = false;
  }
}
function reset() {
  form.reset();
  clearFilters();
  $("#refinements").hidden = true;
  fields.checkInDate.min = date(0);
  fields.checkInDate.value = date(1);
  fields.checkOutDate.value = date(4);
  fields.guestsCount.innerHTML = options(12, "guest");
  fields.roomsCount.innerHTML = options(5, "room");
  $("#sort").selectedIndex = 0;
  dates();
}
function dates() {
  const d = new Date(fields.checkInDate.value + "T00:00Z");
  if (isNaN(d)) return;
  d.setUTCDate(d.getUTCDate() + 1);
  const next = d.toISOString().slice(0, 10);
  fields.checkOutDate.min = next;
  if (fields.checkOutDate.value < next) fields.checkOutDate.value = next;
}
async function search(q = data(form)) {
  const seq = ++sequence;
  const found = await api("hotels/search?" + new URLSearchParams(q));
  if (seq !== sequence) return;
  hotels = found;
  compare.clear();
  compareBar();
  const amenitiesList = [...new Set(hotels.flatMap(amenities))].sort();
  const prior = $("#amenity").value;
  $("#amenity").innerHTML =
    '<option value="">All amenities</option>' +
    amenitiesList.map((a) => `<option>${esc(a)}</option>`).join("");
  if (amenitiesList.includes(prior)) $("#amenity").value = prior;
  query = q;
  if (!q.city && hotels.length)
    $("#cities").innerHTML = hotels
      .map((h) => `<option value="${esc(h.city)}"></option>`)
      .join("");
  render();
}
const destinations = [
  ["Santorini, Greece", "1570077188670-e3a8d69ac5ff"],
  ["Paris, France", "1502602898657-3e91760cbb34"],
  ["Zermatt, Switzerland", "1769029299328-31fa8472ef67"],
];
const destinationImage = (i) =>
  `https://images.unsplash.com/photo-${destinations[i][1]}?${i === 0 ? "w=1920&q=85" : "w=1000&q=80"}`;
let slide = 0;
function previewSlide(index) {
  slide = index;
  const [name] = destinations[slide];
  $("#destination").textContent = name;
  $(".hero").style.setProperty("--scene", `url("${destinationImage(index)}")`);
  document
    .querySelectorAll(".previews button")
    .forEach((b, i) => b.setAttribute("aria-pressed", i === slide));
}
$(".previews").innerHTML = destinations
  .map(
    ([name], i) =>
      `<button aria-label="Preview ${name}" data-act="preview" data-id="${i}"><img alt="" src="${destinationImage(i)}"></button>`,
  )
  .join("");
previewSlide(0);
async function exploreDestination(index) {
  workspace.leave();
  reset();
  previewSlide(index);
  fields.city.value = destinations[index][0].split(",")[0];
  view = "home";
  await search();
  $(".heading").scrollIntoView();
}
const compare = new Set();
function amenities(h) {
  return [
    ...new Set([
      ...(h.amenities || []),
      ...h.availableRooms.flatMap((r) => r.amenities || []),
    ]),
  ];
}
function compareBar() {
  const bar = $("#compareBar");
  bar.hidden = !compare.size;
  bar.innerHTML = `<span>${compare.size} of 3 stays</span>${btn("compareNow", "Compare stays", "", "primary")}${btn("clearCompare", "Clear")}`;
}
function clearFilters() {
  $("#limit").value = "";
  $("#amenity").value = "";
  $("#instantOnly").checked = false;
}
for (const selector of ["#limit", "#amenity", "#instantOnly"])
  $(selector).oninput = render;
function render() {
  if (query) {
    const nights = Math.round(
      (Date.parse(query.checkOutDate) - Date.parse(query.checkInDate)) /
        86400000,
    );
    $("#tripLength").textContent =
      `${nights} night${nights === 1 ? "" : "s"}  /  ${query.guestsCount} guest${+query.guestsCount === 1 ? "" : "s"}`;
  }
  let list = hotels.filter(
    (h) =>
      (!$("#limit").value || h.minPricePerNight <= +$("#limit").value) &&
      (!$("#amenity").value || amenities(h).includes($("#amenity").value)) &&
      (!$("#instantOnly").checked || h.instantBookable),
  );
  if (view === "saved")
    list = list.filter((h) => saved.some((s) => s.hotelId === h.id));
  const sort = $("#sort").value;
  if (sort === "price")
    list.sort((a, b) => a.minPricePerNight - b.minPricePerNight);
  if (sort === "rating") list.sort((a, b) => b.averageRating - a.averageRating);
  if (sort === "instant") list = list.filter((h) => h.instantBookable);
  $("#title").textContent =
    view === "saved"
      ? "Saved stays"
      : query?.city
        ? "Stays in " + query.city
        : "Explore stays";
  document
    .querySelectorAll("nav button")
    .forEach((b) =>
      b.classList.toggle(
        "active",
        b.dataset.act === ($("#workspace").hidden ? view : "desk"),
      ),
    );
  results.innerHTML =
    list
      .map((h) => {
        const liked = saved.some((s) => s.hotelId === h.id);
        return `<article><button class="card" data-act="stay" data-id="${h.id}">
 ${photo(h.photos?.[0] || h.availableRooms[0].photos?.[0])}
 <span class="town">${icon("pin")} ${esc(h.city)}</span><span class="row"><strong>${esc(h.name)}</strong>${h.totalReviews ? "★ " + Number(h.averageRating).toFixed(1) : ""}</span>
 <small>${h.availableRooms.length} room type${h.availableRooms.length === 1 ? "" : "s"} · ${h.instantBookable ? "Instant booking" : "Host approval"}</small>
 ${money(h.minPricePerNight)} <span style="font-weight:400">/ night</span></button>
 <button data-act="save" class="heart" data-id="${h.id}" aria-label="Save ${esc(h.name)}" aria-pressed="${liked}">${icon("heart", liked)}</button><button class="compare" data-act="compare" data-id="${h.id}" aria-pressed="${compare.has(h.id)}">${compare.has(h.id) ? "✓ Added" : "+ Compare"}</button></article>`;
      })
      .join("") ||
    `<div class="empty"><h3>${view === "saved" ? "No saved stays match this search" : "No stays match this search"}</h3><p>Try different dates or a smaller group.</p><br>${btn("home", "Explore all stays")}</div>`;
}
function login(signup = false) {
  show(
    signup ? "Create account" : "Welcome back",
    `<div class="loginCover"><span>roam</span></div><form id="login">${signup ? '<label>Name<input name="name" required autocomplete="name"></label>' : ""}<label>Email<input name="email" type="email" required autocomplete="email"></label><label>Password<input name="password" type="password" minlength="6" required autocomplete="${signup ? "new" : "current"}-password"></label><button class="primary">${signup ? "Create account" : "Sign in"}</button></form>${btn(signup ? "login" : "signup", signup ? "Already registered? Sign in" : "Create an account")}`,
  );
}
async function stay(id, roomId) {
  const h = hotels.find((x) => x.id === id);
  const rooms = h.availableRooms
      .slice()
      .sort((a, b) => a.totalPrice - b.totalPrice),
    room = rooms.find((r) => r.roomId === roomId) || rooms[0];
  const [quote, reviews] = await Promise.all([
    api(
      `hotels/${id}/rooms/${room.roomId}/pricing?` + new URLSearchParams(query),
    ),
    api(`hotels/${id}/reviews`),
  ]);
  const b = quote.priceBreakdown;
  show(
    h.name,
    `<div class="details"><section>${photo(room.photos?.[0] || h.photos?.[0])}<div class="gallery">${[
      ...new Set([...(room.photos || []), ...(h.photos || [])]),
    ]
      .filter((u) => /^https:\/\//i.test(u))
      .map(
        (u, i) =>
          `<button aria-label="Photo ${i + 1}" data-act="gallery" data-id="${i}">${photo(u)}</button>`,
      )
      .join(
        "",
      )}</div><h3>${esc(h.city)} · ${quote.totalNights} nights</h3><p>${query.checkInDate} — ${query.checkOutDate} · ${query.guestsCount} guest(s) · ${query.roomsCount} room(s)</p>
 <p>${esc([...(h.amenities || []), ...(room.amenities || [])].join(" · "))}</p>
 </section><section class="stack"><label>Room type<select id="room">${rooms.map((r) => `<option value="${r.roomId}" ${room === r ? "selected" : ""}>${esc(r.roomType)} · ${money(r.avgPricePerNight)} / night</option>`).join("")}</select></label>
 <div class="box">${line("Room subtotal", money(b.nightlyTotal))}${b.discountAmount ? line("Discount", money(-b.discountAmount)) : ""}${line("Cleaning", money(b.cleaningFee))}${line("Service fee", money(b.serviceFee))}${line("Taxes", money(b.taxAmount))}${line("Total", money(quote.totalPrice))}</div>
 <small>${esc(quote.cancellationPolicy)} cancellation · ${h.instantBookable ? "15-minute payment hold" : "Host approval required"}</small>
 ${btn("guests", "Continue to guest details", id, "primary")}
 </section></div><h3>Reviews (${h.totalReviews || 0})</h3>${reviews.map((r) => `<p>★ ${r.overallRating} · ${esc(r.userName)}<br>${esc(r.comment)}</p>`).join("")}`,
  );
  $("#room").onchange = (e) => guard(() => stay(id, +e.target.value), e.target);
  $("#panel [data-act=guests]").dataset.room = room.roomId;
}
function guests(id, roomId) {
  const h = hotels.find((x) => x.id === id);
  show(
    "Guest details",
    `<p>${esc(h.name)} · ${query.checkInDate} — ${query.checkOutDate}</p><form id="book" data-hotel="${id}" data-room="${roomId}">${Array.from({ length: +query.guestsCount }, (_, i) => `<div class="box"><label>Guest ${i + 1} name<input required name="name${i}" value="${i ? "" : esc(user.name)}"></label><label>Gender<select required name="gender${i}"><option value="">Select</option><option value="FEMALE">Female</option><option value="MALE">Male</option><option value="OTHER">Other</option></select></label></div>`).join("")}<button class="primary">${h.instantBookable ? "Reserve for 15 minutes" : "Request booking"}</button></form>`,
  );
}
async function trips() {
  const list = await api("bookings/my-bookings");
  show(
    "Your trips",
    list
      .map(
        (
          b,
        ) => `<div class="box"><h3>${esc(b.hotelName)}</h3>${line(b.status, money(b.totalPrice))}<p>${b.checkInDate} — ${b.checkOutDate}<br>${esc(b.roomType)}</p>
 ${b.status === "RESERVED" ? btn("checkout", "Complete payment", b.id, "primary") : ""}
 <div class="row">${btn("message", "Message host", b.id)}
 ${b.status !== "CANCELLED" && b.checkInDate >= date(0) ? btn("cancel", "Cancel trip", b.id) : ""}
 ${b.status === "CONFIRMED" && b.checkOutDate <= date(0) ? btn("review", "Review stay", b.id) : ""}</div></div>`,
      )
      .join("") ||
      "<p>No trips yet. Explore stays to make your first booking.</p>",
  );
}
async function inbox(id, bookingId) {
  const list = await api("conversations");
  const c = list.find(
    (x) => x.id === id || (x.bookingId === bookingId && bookingId),
  );
  if (!c && !bookingId)
    return show(
      "Inbox",
      list
        .map((x) =>
          btn("thread", x.hotelName + " · " + x.lastMessageContent, x.id),
        )
        .join("") || "<p>Start a conversation from Trips.</p>",
    );
  const messages = c ? await api("conversations/" + c.id + "/messages") : [];
  show(
    c?.hotelName || "New message",
    `${messages.map((m) => `<div class="box"><b>${esc(m.senderName)}</b><p>${esc(m.content)}</p></div>`).join("")}<form id="message" data-booking="${bookingId || c.bookingId}"><label>Message<textarea name="content" required></textarea></label><button class="primary">Send</button></form>${btn("inbox", "All conversations")}`,
  );
}
const admin = "admin/hotels";
async function host() {
  dialog.close();
  return workspace.open("properties");
}
async function manage(id) {
  const base = admin + "/" + id;
  const [h, rooms, list] = await Promise.all([
    api(base),
    api(base + "/rooms"),
    api(base + "/bookings"),
  ]);
  show(
    h.name,
    `${btn("new", "Edit property", id)}<h3>Rooms</h3>${rooms.map((r) => `<div class="box">${line(r.type, money(r.basePrice))}${btn("room", "Edit room", id + "-" + r.id)}${btn("inventory", "Manage availability", id + "-" + r.id)}</div>`).join("")}
 ${btn("room", "Add room", id)}<h3>Bookings</h3>${list.map((b) => `<div class="box">${line(b.userName, b.status)}<p>${b.checkInDate} — ${b.checkOutDate} · ${money(b.totalPrice)}</p><div class="row">${btn("message", "Message guest", b.id)}${b.status === "REQUESTED" ? btn("accept", "Accept", id + "-" + b.id) + btn("reject", "Reject", id + "-" + b.id) : ""}</div></div>`).join("") || "<p>No bookings yet.</p>"}${btn("host", "All properties")}`,
  );
}
const input = (label, name, attrs = "") =>
  `<label>${label}<input name="${name}" required ${attrs}></label>`;
async function action(a, key = "", room) {
  const [id, child] = key.split("-").map(Number);
  if (
    !user &&
    ["saved", "save", "trips", "guests", "inbox", "account"].includes(a)
  ) {
    afterLogin = a === "account" ? null : () => action(a, key, room);
    return login();
  }
  switch (a) {
    case "close":
      return dialog.close();
    case "signup":
      return login(true);
    case "login":
      return login();
    case "account":
      return workspace.open("profile");
    case "logout":
      auth(null);
      dialog.close();
      return action("home");
    case "desk":
      return workspace.open();
    case "home":
      workspace.leave();
      view = "home";
      reset();
      return search();
    case "gallery":
      $(".details .photo img").src =
        document.querySelectorAll(".gallery img")[id].src;
      return;
    case "preview":
      return previewSlide(id);
    case "discover":
      return exploreDestination(id);
    case "previous":
    case "next":
      return previewSlide(
        (slide + (a === "next" ? 1 : destinations.length - 1)) %
          destinations.length,
      );
    case "refine":
      $("#refinements").hidden = !$("#refinements").hidden;
      return;
    case "clearFilters":
      clearFilters();
      return render();
    case "compare":
      if (compare.has(id)) compare.delete(id);
      else if (compare.size < 3) compare.add(id);
      else return say("Choose up to three stays.");
      compareBar();
      return render();
    case "clearCompare":
      compare.clear();
      compareBar();
      return render();
    case "compareNow":
      if (compare.size < 2) return say("Choose another stay to compare.");
      return show(
        "Compare stays",
        `<div class="comparison">${hotels
          .filter((h) => compare.has(h.id))
          .map(
            (h) =>
              `<section>${photo(h.photos?.[0])}<h3>${esc(h.name)}</h3><p>${esc(h.city)}</p><strong>From ${money(h.minPricePerNight)} / night</strong><small>${h.instantBookable ? "Instant booking" : "Host approval"}</small>${btn("stay", "View rooms", h.id, "primary")}<small>${esc(amenities(h).join(" · "))}</small></section>`,
          )
          .join("")}</div>`,
      );
    case "island":
      fields.city.value = destinations[slide][0].split(",")[0];
      view = "home";
      await search();
      return $(".heading").scrollIntoView();
    case "saved":
      workspace.leave();
      saved = await api("wishlists");
      view = "saved";
      return search();
    case "save":
      await api("wishlists/toggle/" + id, "POST");
      saved = await api("wishlists");
      return render();
    case "stay":
      return stay(id);
    case "guests":
      return guests(id, room);
    case "trips":
      return trips();
    case "checkout": {
      const b = await api("bookings/" + id);
      return show(
        "Complete your stay",
        `<h3>${esc(b.hotelName)}</h3>${line("Total", money(b.totalPrice))}<p>Pay within 15 minutes of reservation or host approval. This simulated payment moves no money.</p>${btn("pay", "Simulate payment · " + money(b.totalPrice), id, "primary")}${btn("trips", "View trips")}`,
      );
    }
    case "pay": {
      const b = await api("bookings/" + id);
      await api("payments/process", "POST", {
        bookingId: id,
        amount: b.totalPrice,
        paymentMethod: "CREDIT_CARD",
      });
      await trips();
      say("Booking confirmed.");
      return;
    }
    case "cancel": {
      const b = await api("bookings/" + id),
        q = await api("bookings/" + id + "/cancellation-quote");
      return show(
        "Cancel this trip?",
        `<h3>${esc(b.hotelName)}</h3>${b.status === "CONFIRMED" ? line("Refund", money(q.refundAmount)) + "<p>" + esc(q.explanation) + "</p>" : "<p>Your unpaid reservation will be released.</p>"}${btn("release", "Confirm cancellation", id, "primary")}${btn("trips", "Keep booking")}`,
      );
    }
    case "release":
      await api("bookings/" + id + "/cancel", "POST");
      await trips();
      return search(query);
    case "review":
      return show(
        "Review stay",
        `<form id="review" data-booking="${id}"><label>Rating<select name="overallRating">${options(5, "star")}</select></label><label>Review<textarea required name="comment"></textarea></label><button class="primary">Post review</button></form>`,
      );
    case "inbox":
      return inbox();
    case "thread":
      return inbox(id);
    case "message":
      return inbox(null, id);
    case "host":
      return host();
    case "manage":
      return manage(id);
    case "new": {
      const h = id ? await api(admin + "/" + id) : null;
      show(
        h ? "Edit property" : "Add a property",
        `<form id="property" data-hotel="${id}">${input("Property name", "name")}${input("City", "city")}${input("Photo URL", "photo", 'type="url" pattern="https://.*"')}${input("Amenities, comma separated", "amenities")}<label>Booking policy<select name="instant"><option value="yes">Instant</option><option value="no">Host approval</option></select></label><button class="primary">${h ? "Save changes" : "Save draft"}</button></form>`,
      );
      if (h) {
        const fields = $("#property").elements;
        $("#property").original = h;
        fields.name.value = h.name;
        fields.city.value = h.city;
        fields.photo.value = h.photos?.[0] || "";
        fields.amenities.value = (h.amenities || []).join(", ");
        fields.instant.value = h.instantBookable ? "yes" : "no";
      }
      return;
    }
    case "room": {
      const r = child ? await api(admin + "/" + id + "/rooms/" + child) : null;
      show(
        r ? "Edit room" : "Add room",
        `<form id="addRoom" data-room="${child || 0}" data-hotel="${id}">${input("Room type", "type")}${input("Nightly price in USD", "basePrice", 'type="number" min="0.01" step="0.01"')}${input("Guests per room", "capacity", 'type="number" min="1"')}${input("Number of rooms", "totalCount", 'type="number" min="1"')}<button class="primary">Save room</button></form>`,
      );
      if (r) {
        const f = $("#addRoom");
        f.original = r;
        for (const k of ["type", "basePrice", "capacity", "totalCount"])
          f.elements[k].value = r[k];
      }
      return;
    }
    case "inventory":
      return show(
        "Manage availability",
        `<form id="inventory" data-hotel="${id}" data-room="${child}">${input("From", "startDate", `type="date" value="${date(1)}"`)}${input("Through", "endDate", `type="date" value="${date(3)}"`)}<label>Action<select name="mode"><option value="view">View inventory</option><option value="closed">Close dates</option><option value="open">Reopen dates</option><option value="surge">Set price multiplier</option><option value="generate">Generate missing nights</option></select></label>${input("Price multiplier for rate changes", "surgeFactor", 'type="number" min="0.1" max="999" step="0.01" value="1"')}<button class="primary">Apply</button></form><div id="nights" class="stack"></div>${btn("manage", "Back to property", id)}`,
      );
    case "activate":
    case "deactivate":
      await api(admin + "/" + a + "/" + id, "PATCH");
      await host();
      return search(query);
    case "accept":
    case "reject":
      await api(admin + "/" + id + "/bookings/" + child + "/" + a, "POST");
      await manage(id);
      return search(query);
  }
}
async function submit(f) {
  const v = data(f),
    hotelId = +f.dataset.hotel,
    roomId = +f.dataset.room,
    bookingId = +f.dataset.booking;
  switch (f.id) {
    case "search":
      view = "home";
      await search();
      return $(".heading").scrollIntoView();
    case "login": {
      auth(await api(v.name ? "auth/signup" : "auth/login", "POST", v));
      dialog.close();
      saved = await api("wishlists");
      render();
      const next = afterLogin;
      afterLogin = null;
      return next ? next() : workspace.open();
    }
    case "book": {
      const guests = Array.from({ length: +query.guestsCount }, (_, i) => ({
        name: v["name" + i],
        gender: v["gender" + i],
      }));
      const b = await api("bookings", "POST", {
        hotelId,
        roomId,
        guests,
        roomsCount: +query.roomsCount,
        checkInDate: query.checkInDate,
        checkOutDate: query.checkOutDate,
      });
      dialog.close();
      await (b.status === "RESERVED"
        ? action("checkout", String(b.id))
        : trips());
      return search(query);
    }
    case "message":
      await api("bookings/" + bookingId + "/messages", "POST", v);
      return inbox(null, bookingId);
    case "review":
      await api("reviews", "POST", {
        bookingId,
        overallRating: +v.overallRating,
        comment: v.comment,
      });
      await trips();
      say("Review posted.");
      return search(query);
    case "property": {
      const h = await api(
        hotelId ? admin + "/" + hotelId : admin,
        hotelId ? "PATCH" : "POST",
        {
          name: v.name,
          city: v.city,
          photos: [v.photo, ...(f.original?.photos?.slice(1) || [])],
          amenities: v.amenities.split(",").map((s) => s.trim()),
          ...(hotelId
            ? {}
            : {
                active: false,
                cleaningFee: 0,
                weeklyDiscountPercent: 0,
                cancellationPolicy: "FLEXIBLE",
              }),
          instantBookable: v.instant === "yes",
        },
      );
      await manage(h.id);
      return search(query);
    }
    case "addRoom":
      await api(
        admin + "/" + hotelId + "/rooms" + (roomId ? "/" + roomId : ""),
        roomId ? "PUT" : "POST",
        {
          type: v.type,
          basePrice: +v.basePrice,
          capacity: +v.capacity,
          totalCount: +v.totalCount,
          photos: f.original?.photos || [],
          amenities: f.original?.amenities || [],
        },
      );
      await manage(hotelId);
      return search(query);
    case "inventory": {
      const base = admin + "/" + hotelId + "/rooms/" + roomId + "/inventories",
        dates = { startDate: v.startDate, endDate: v.endDate };
      if (v.mode === "generate") await api(base + "/generate", "POST", dates);
      if (v.mode === "surge")
        await api(base + "/surge", "PATCH", {
          ...dates,
          surgeFactor: +v.surgeFactor,
        });
      if (["closed", "open"].includes(v.mode))
        await api(base + "/status", "PATCH", {
          ...dates,
          closed: v.mode === "closed",
        });
      const nights = await api(base + "?" + new URLSearchParams(dates));
      $("#nights").innerHTML =
        nights
          .map((n) =>
            line(
              n.date,
              n.closed
                ? "Closed"
                : n.totalCount - n.bookedCount + " left · " + money(n.price),
            ),
          )
          .join("") || "No inventory for these dates.";
      return search(query);
    }
  }
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-act]");
  if (b) guard(() => action(b.dataset.act, b.dataset.id, +b.dataset.room), b);
});
document.addEventListener("submit", (e) => {
  e.preventDefault();
  if (!e.target.closest("#workspace"))
    guard(() => submit(e.target), e.submitter);
});
fields.checkInDate.onchange = dates;
$("#sort").onchange = render;
reset();
auth(user);
guard(async () => {
  try {
    await search();
  } catch (e) {
    results.textContent = "Could not load stays. Search again to retry.";
    throw e;
  }
  if (user) {
    saved = await api("wishlists");
    render();
  }
});
