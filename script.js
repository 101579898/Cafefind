/* =========================================================
   Café Finder — shared app logic (jQuery)
   Each page sets <body data-page="..."> and this file renders
   the navigation and runs that page's setup. The Home map lives
   in map.js.
   ========================================================= */
(function ($) {
  "use strict";

  var CAFES = window.CAFES || [];
  var STORE_KEY = "cafefind:v1";

  /* ---------- Storage (saved, favourites, recently viewed, profile) ---------- */
  var defaults = {
    saved: [],
    favs: [],
    recent: [],
    prefs: [],
    profile: { name: "Megan T.", bio: "Matcha over everything. Always hunting for a sunny window seat." }
  };
  function load() {
    try { return $.extend(true, {}, defaults, JSON.parse(localStorage.getItem(STORE_KEY)) || {}); }
    catch (e) { return $.extend(true, {}, defaults); }
  }
  var state = load();
  function save() { try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* private mode */ } }
  function clean(list) { return list.filter(function (id) { return !!byId(id); }); }

  var Store = {
    isSaved: function (id) { return state.saved.indexOf(id) > -1; },
    isFav: function (id) { return state.favs.indexOf(id) > -1; },
    toggle: function (listName, id) {
      var list = state[listName], i = list.indexOf(id);
      if (i > -1) list.splice(i, 1); else list.unshift(id);
      save();
      return i === -1;
    },
    addRecent: function (id) {
      state.recent = [id].concat(state.recent.filter(function (x) { return x !== id; })).slice(0, 12);
      save();
    },
    clearRecent: function () { state.recent = []; save(); },
    saved: function () { return clean(state.saved).map(byId); },
    favs: function () { return clean(state.favs).map(byId); },
    recent: function () { return clean(state.recent).map(byId); },
    prefs: function () { return state.prefs.slice(); },
    setPref: function (key) { state.prefs = key ? [key] : []; save(); },
    profile: function () { return state.profile; },
    setProfile: function (p) { state.profile = $.extend({}, state.profile, p); save(); },
    reset: function () { state = $.extend(true, {}, defaults); save(); }
  };

  /* ---------- Helpers ---------- */
  function byId(id) {
    for (var i = 0; i < CAFES.length; i++) if (CAFES[i].id === id) return CAFES[i];
    return null;
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function param(name) { return new URLSearchParams(location.search).get(name); }
  function street(c) {
    if (!c.address) return "Toronto";
    var parts = c.address.split(",").map(function (p) { return p.trim(); });
    for (var i = 0; i < parts.length; i++) if (/^\d/.test(parts[i])) return parts[i];
    return parts[0];
  }
  function city(c) {
    var m = (c.address || "").match(/,\s*([^,]+),\s*ON/);
    return m ? m[1] : "Toronto";
  }
  function mainTag(c) {
    var order = ["matcha", "games", "pastries", "tea", "coffee"];
    for (var i = 0; i < order.length; i++) if (c.tags.indexOf(order[i]) > -1) return order[i];
    return "coffee";
  }
  var TAG_ICON = { coffee: "bi-cup-hot", matcha: "bi-flower1", tea: "bi-cup-straw", pastries: "bi-cake2", games: "bi-dice-5" };
  var TAG_LABELS = { tea: "Tea", matcha: "Matcha", coffee: "Coffee", pastries: "Pastries", games: "Board games" };

  function placeQuery(c) { return c.address ? c.name + ", " + c.address.replace(/\s*\(.*?\)/, "") : c.lat + "," + c.lng; }
  function directionsUrl(c) { return "https://www.google.com/maps/dir/?api=1&destination=" + encodeURIComponent(placeQuery(c)); }
  function mapsUrl(c) { return "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(placeQuery(c)); }

  // Photo if we have one, otherwise a soft artwork (never a stock photo of another café)
  function art(c, cls) {
    var t = mainTag(c);
    if (c.photo) return '<div class="cafe-art ' + (cls || "") + '"><img src="' + esc(c.photo) + '" alt="' + esc(c.name) + '" loading="lazy"></div>';
    var letter = c.name.replace(/^[^A-Za-z0-9]+/, "").charAt(0).toUpperCase();
    return '<div class="cafe-art art-' + t + " " + (cls || "") + '" aria-hidden="true"><div class="art">' +
      '<span class="art-letter">' + esc(letter) + '</span><i class="bi ' + TAG_ICON[t] + ' art-icon"></i></div></div>';
  }
  function saveBtn(c) {
    var on = Store.isSaved(c.id);
    return '<button class="save-btn' + (on ? " on" : "") + '" data-save="' + esc(c.id) + '" aria-pressed="' + on + '" aria-label="' +
      (on ? "Remove " : "Save ") + esc(c.name) + '"><i class="bi ' + (on ? "bi-bookmark-fill" : "bi-bookmark") + '"></i></button>';
  }
  function fmtDist(km) { return km < 1 ? Math.round(km * 1000) + " m" : km.toFixed(1) + " km"; }

  // The original café card: photo, name, type — plus a save button
  // opts.link (default true): whole card opens the café page
  // opts.dist: distance in km to show
  function cardHTML(c, i, opts) {
    opts = opts || {};
    var link = opts.link !== false;
    return '<article class="cafe-card" data-id="' + esc(c.id) + '" style="animation-delay:' + Math.min(i || 0, 12) * 30 + 'ms">' +
      art(c) + saveBtn(c) +
      '<div class="cafe-info"><div class="cafe-name">' + esc(c.name) + '</div>' +
      '<div class="cafe-type">' + esc(c.category) + ' · ' + esc(street(c)) + '</div>' +
      (opts.dist != null ? '<div class="cafe-dist">' + fmtDist(opts.dist) + ' away</div>' : "") + '</div>' +
      (link ? '<a class="stretched" href="cafe.html?id=' + encodeURIComponent(c.id) + '"><span class="visually-hidden">View ' + esc(c.name) + '</span></a>' : "") +
      '</article>';
  }
  function cards(list) { return list.map(function (c, i) { return cardHTML(c, i); }).join(""); }

  function distanceKm(a, b) {
    var R = 6371, r = Math.PI / 180;
    var dLat = (b.lat - a.lat) * r, dLng = (b.lng - a.lng) * r;
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.asin(Math.sqrt(h));
  }

  /* ---------- Filters & search ---------- */
  // Tag filters only appear when at least one café in the data has that tag
  var FILTERS = [
    { key: "all", label: "All", icon: "bi-grid" },
    { key: "saved", label: "Saved", icon: "bi-bookmark" },
    { key: "coffee", label: "Coffee", icon: "bi-cup-hot" },
    { key: "matcha", label: "Matcha & tea", icon: "bi-flower1", tags: ["matcha", "tea"] },
    { key: "pastries", label: "Pastries & desserts", icon: "bi-cake2" },
    { key: "games", label: "Board games", icon: "bi-dice-5" },
    { key: "study", label: "Study-friendly", icon: "bi-laptop" },
    { key: "aesthetic", label: "Aesthetic", icon: "bi-stars" },
    { key: "quiet", label: "Quiet", icon: "bi-moon" },
    { key: "social", label: "Social", icon: "bi-people" }
  ];
  function tagLabel(t) { return TAG_LABELS[t] || (FILTERS.filter(function (f) { return f.key === t; })[0] || {}).label || t; }
  function matchesFilter(c, key) {
    if (!key || key === "all") return true;
    if (key === "saved") return Store.isSaved(c.id);
    var f = FILTERS.filter(function (x) { return x.key === key; })[0];
    return ((f && f.tags) || [key]).some(function (t) { return c.tags.indexOf(t) > -1; });
  }
  function norm(s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, ""); }
  function matchesQuery(c, q) {
    if (!q) return true;
    var hay = norm([c.name, c.address, c.category, c.tags.map(tagLabel).join(" ")].join(" "));
    return norm(q).split(/\s+/).every(function (w) { return hay.indexOf(w) > -1; });
  }
  function availableFilters() {
    return FILTERS.filter(function (f) {
      return f.key === "all" || f.key === "saved" || CAFES.some(function (c) { return matchesFilter(c, f.key); });
    });
  }
  function chipsHTML(active) {
    return availableFilters().map(function (f) {
      return '<button type="button" class="chip' + (f.key === active ? " active" : "") + '" data-filter="' + f.key + '" aria-pressed="' + (f.key === active) + '">' +
        '<i class="bi ' + f.icon + '"></i>' + f.label + '</button>';
    }).join("");
  }
  function revealActiveChip($chips) {
    var el = $chips.find(".chip.active")[0];
    if (el && el.offsetLeft + el.offsetWidth > $chips[0].clientWidth) $chips[0].scrollLeft = el.offsetLeft - 16;
  }
  function sortCafes(list) {
    var bare = function (s) { return s.replace(/^[^A-Za-z]+/, ""); };
    return list.slice().sort(function (a, b) {
      if (!!b.photo !== !!a.photo) return b.photo ? 1 : -1;
      return bare(a.name).localeCompare(bare(b.name));
    });
  }

  /* ---------- Toast ---------- */
  var toastTimer;
  function toast(msg) {
    var $t = $(".toast-cafe");
    if (!$t.length) $t = $('<div class="toast-cafe" role="status" aria-live="polite"></div>').appendTo("body");
    $t.text(msg).addClass("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { $t.removeClass("show"); }, 1800);
  }

  /* ---------- Navigation (the original four icons) ---------- */
  var NAV = [
    { key: "home", label: "Home", href: "index.html", icon: "bi-house", iconOn: "bi-house-fill" },
    { key: "find", label: "Find a café", href: "findcafe.html", icon: "bi-geo-alt", iconOn: "bi-geo-alt-fill" },
    { key: "saved", label: "Saved", href: "saved.html", icon: "bi-bookmark", iconOn: "bi-bookmark-fill" },
    { key: "profile", label: "Profile", href: "profile.html", icon: "bi-person", iconOn: "bi-person-fill" }
  ];
  function renderNav(page) {
    var top = '<header class="topbar"><div class="topbar-inner">' +
      '<a class="brand" href="index.html"><span class="brand-mark"><i class="bi bi-cup-hot"></i></span>Cafe Finder</a>' +
      '<nav class="topnav" aria-label="Main">' + NAV.map(function (n) {
        return '<a href="' + n.href + '"' + (n.key === page ? ' class="active" aria-current="page"' : "") + ">" + n.label + "</a>";
      }).join("") + "</nav>" +
      '<a class="topbar-avatar" href="profile.html" aria-label="Your profile"><img src="circle.png" alt=""></a>' +
      "</div></header>";
    var tabs = '<nav class="tabbar" aria-label="Main">' + NAV.map(function (n) {
      var on = n.key === page;
      return '<a href="' + n.href + '" aria-label="' + n.label + '"' + (on ? ' class="active" aria-current="page"' : "") + '><i class="bi ' + (on ? n.iconOn : n.icon) + '"></i></a>';
    }).join("") + "</nav>";
    $("body").prepend(top).append(tabs);
  }

  /* ---------- Global interactions ---------- */
  function bindGlobal() {
    $(document).on("click", "[data-save]", function (e) {
      e.preventDefault();
      e.stopPropagation();
      var id = $(this).attr("data-save"), c = byId(id);
      var on = Store.toggle("saved", id);
      $('[data-save="' + id + '"]').each(function () {
        var $b = $(this);
        $b.toggleClass("on", on).attr("aria-pressed", on).attr("aria-label", (on ? "Remove " : "Save ") + c.name);
        $b.find("i").attr("class", "bi " + (on ? "bi-bookmark-fill" : "bi-bookmark"));
        $b.removeClass("pop"); void this.offsetWidth; if (on) $b.addClass("pop");
      });
      toast(on ? "Saved " + c.name : "Removed from saved");
      $(document).trigger("cafe:saved", [id, on]);
    });
    $(document).on("input", ".search input", function () {
      $(this).closest(".search").toggleClass("has-value", !!this.value);
    });
    $(document).on("click", ".search-clear", function () {
      $(this).closest(".search").find("input").val("").trigger("input").trigger("focus");
    });
  }

  /* =========================================================
     Pages
     ========================================================= */
  var Pages = {};

  /* ---------- Find a café (search + filters) ---------- */
  Pages.find = function () {
    var q = param("q") || "";
    var filter = param("filter") || "all";
    if (!availableFilters().some(function (f) { return f.key === filter; })) filter = "all";
    var $input = $("#findSearch input").val(q).trigger("input");
    var $chips = $("#findChips");
    var first = true;

    function render() {
      var scroll = $chips.scrollLeft();
      $chips.html(chipsHTML(filter));
      if (first) { revealActiveChip($chips); first = false; } else $chips.scrollLeft(scroll);
      var list = sortCafes(CAFES.filter(function (c) { return matchesFilter(c, filter) && matchesQuery(c, q); }));
      $("#resultCount").text(list.length + (list.length === 1 ? " café" : " cafés") + (q ? " matching “" + q + "”" : ""));
      $("#findGrid").html(list.length ? cards(list) :
        '<div class="empty" style="grid-column:1/-1"><i class="bi bi-cup"></i><h3>No cafés found</h3>' +
        (filter === "saved" && !q ? "You haven't saved any cafés yet." : "Try a different search or filter.") +
        ' <a href="findcafe.html">Clear all</a></div>');
      var url = new URL(location.href);
      q ? url.searchParams.set("q", q) : url.searchParams.delete("q");
      filter !== "all" ? url.searchParams.set("filter", filter) : url.searchParams.delete("filter");
      history.replaceState(null, "", url);
    }
    var t;
    $input.on("input", function () {
      var v = this.value;
      clearTimeout(t);
      t = setTimeout(function () { q = $.trim(v); render(); }, 120);
    });
    $("#findSearch").on("submit", function (e) { e.preventDefault(); $input.trigger("blur"); });
    $chips.on("click", "[data-filter]", function () { filter = $(this).data("filter"); render(); });
    $(document).on("cafe:saved", function () { if (filter === "saved") render(); });
    render();
  };

  /* ---------- Café page (original layout) ---------- */
  Pages.cafe = function () {
    var c = byId(param("id"));
    var $root = $("#cafeRoot");
    if (!c) {
      $root.html('<div class="cafe-content"><div class="empty" style="margin-top:40px"><i class="bi bi-cup"></i><h3>Café not found</h3>This café may have been removed. <a href="findcafe.html">Find a café</a></div></div>');
      return;
    }
    document.title = c.name + " · Cafe Finder";
    Store.addRecent(c.id);

    var saved = Store.isSaved(c.id), fav = Store.isFav(c.id);
    var about = c.description || (c.category + " on " + street(c) + (city(c) !== "Toronto" ? " in " + city(c) : "") + ", from your Google Maps café collection.");
    var SHORT = 160;
    var isLong = about.length > SHORT;
    var short = isLong ? about.slice(0, about.lastIndexOf(" ", SHORT)) + "… " : about;
    var isInsta = /instagram/.test(c.website);

    $root.html(
      '<div class="cafe-header">' + art(c) +
        '<button class="round-btn back" id="backBtn" aria-label="Back"><i class="bi bi-chevron-left"></i></button>' +
      "</div>" +
      '<div class="cafe-content">' +
        '<h1 class="cafe-title">' + esc(c.name) + "</h1>" +
        '<div class="cafe-category">' + esc(c.category) + "</div>" +
        '<p class="cafe-address">' + (c.address ? esc(c.address) : "Address not listed — see Google Maps") + "</p>" +
        '<div class="cafe-actions">' +
          '<a class="btn-cafe" href="' + directionsUrl(c) + '" target="_blank" rel="noopener"><i class="bi bi-sign-turn-right"></i>Directions</a>' +
          '<button class="btn-cafe ghost' + (saved ? " on" : "") + '" id="detailSave"><i class="bi ' + (saved ? "bi-bookmark-fill" : "bi-bookmark") + '"></i><span>' + (saved ? "Saved" : "Save") + "</span></button>" +
          '<button class="btn-cafe ghost' + (fav ? " on" : "") + '" id="detailFav"><i class="bi ' + (fav ? "bi-heart-fill" : "bi-heart") + '"></i><span>Favourite</span></button>' +
        "</div>" +
        '<div class="cafe-description" id="desc">' + esc(short) +
          (isLong ? '<button class="read-more" id="readMore">more</button>' : "") + "</div>" +
        '<div class="hours-section"><div class="hours-title">Hours:</div>' +
          '<div class="hours-time">' + (c.hours ? esc(c.hours) : '<a href="' + mapsUrl(c) + '" target="_blank" rel="noopener">Check today\'s hours on Google Maps</a>') + "</div></div>" +
        (c.gallery && c.gallery.length ? '<div class="cafe-photos-section"><h2 class="section-title" style="margin-bottom:12px">Photos</h2><div class="photos-grid">' +
          c.gallery.map(function (src) { return '<div class="photo-item"><img src="' + esc(src) + '" alt="Photo at ' + esc(c.name) + '" loading="lazy"></div>'; }).join("") + "</div></div>" : "") +
        '<div class="info-list">' +
          (c.website ? '<div class="info-row"><i class="bi ' + (isInsta ? "bi-instagram" : "bi-globe2") + '"></i><a href="' + esc(c.website) + '" target="_blank" rel="noopener">' +
            esc(c.website.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")) + "</a></div>" : "") +
          '<div class="info-row"><i class="bi bi-geo-alt"></i><a href="' + mapsUrl(c) + '" target="_blank" rel="noopener">Open in Google Maps</a></div>' +
          '<div class="info-row"><i class="bi bi-map"></i><a href="index.html?cafe=' + encodeURIComponent(c.id) + '">See it on the Cafe Finder map</a></div>' +
        "</div>" +
        '<div id="miniMap" role="img" aria-label="Map showing ' + esc(c.name) + '"></div>' +
        '<div class="section"><div class="section-head"><h2>Nearby cafés</h2></div><div class="horizontal-scroll" id="nearby"></div></div>' +
      "</div>"
    );

    $("#readMore").on("click", function () { $("#desc").text(about); });

    var nearby = CAFES.filter(function (x) { return x.id !== c.id; })
      .map(function (x) { return { c: x, d: distanceKm(c, x) }; })
      .sort(function (a, b) { return a.d - b.d; }).slice(0, 8);
    $("#nearby").html(nearby.map(function (n, i) { return cardHTML(n.c, i, { dist: n.d }); }).join(""));

    $("#backBtn").on("click", function () {
      if (document.referrer && new URL(document.referrer).origin === location.origin && history.length > 1) history.back();
      else location.href = "index.html";
    });

    function toggleBtn($b, listName, iconOn, iconOff, label, msgOn, msgOff) {
      var on = Store.toggle(listName, c.id);
      $b.toggleClass("on", on).find("i").attr("class", "bi " + (on ? iconOn : iconOff));
      $b.find("span").text(label(on));
      $b.removeClass("pop"); void $b[0].offsetWidth; if (on) $b.addClass("pop");
      toast(on ? msgOn : msgOff);
    }
    $("#detailSave").on("click", function () {
      toggleBtn($(this), "saved", "bi-bookmark-fill", "bi-bookmark", function (on) { return on ? "Saved" : "Save"; }, "Saved to your list", "Removed from saved");
    });
    $("#detailFav").on("click", function () {
      toggleBtn($(this), "favs", "bi-heart-fill", "bi-heart", function () { return "Favourite"; }, "Added to favourites", "Removed from favourites");
    });

    if (window.L) {
      var m = L.map("miniMap", { zoomControl: false, scrollWheelZoom: false, dragging: !L.Browser.mobile }).setView([c.lat, c.lng], 16);
      CF.tiles().addTo(m);
      L.marker([c.lat, c.lng], { icon: CF.pinIcon(true), keyboard: false }).addTo(m)
        .on("click", function () { location.href = "index.html?cafe=" + encodeURIComponent(c.id); });
    }
  };

  /* ---------- Saved ---------- */
  Pages.saved = function () {
    var tab = param("tab") === "favs" ? "favs" : "saved";
    function render() {
      var saved = Store.saved(), favs = Store.favs();
      $("#nSaved").text(saved.length);
      $("#nFavs").text(favs.length);
      $(".seg button").removeClass("active").attr("aria-selected", "false");
      $('.seg button[data-tab="' + tab + '"]').addClass("active").attr("aria-selected", "true");
      var list = tab === "saved" ? saved : favs;
      $("#savedGrid").html(list.length ? cards(list) :
        '<div class="empty" style="grid-column:1/-1"><i class="bi ' + (tab === "saved" ? "bi-bookmark" : "bi-heart") + '"></i>' +
        "<h3>" + (tab === "saved" ? "Nothing saved yet" : "No favourites yet") + "</h3>" +
        (tab === "saved" ? "Tap the bookmark on any café to keep it here." : "Open a café and tap Favourite for the ones you love.") +
        ' <a href="index.html">Browse the map</a></div>');
      var url = new URL(location.href);
      tab === "favs" ? url.searchParams.set("tab", "favs") : url.searchParams.delete("tab");
      history.replaceState(null, "", url);
    }
    $(".seg").on("click", "button", function () { tab = $(this).data("tab"); render(); });
    $(document).on("cafe:saved", function () { setTimeout(render, 250); });
    render();
  };

  /* ---------- Profile (original red page) ---------- */
  Pages.profile = function () {
    function renderHeader() {
      var p = Store.profile();
      $("#profileName").text(p.name);
      $("#profileBio").text(p.bio || "");
    }
    function rail(sel, list, emptyMsg) {
      $(sel).html(list.length ? cards(list) : '<div class="empty" style="width:100%">' + emptyMsg + "</div>")
        .css("display", list.length ? "" : "block");
    }
    function renderLists() {
      var saved = Store.saved(), favs = Store.favs(), recent = Store.recent();
      $("#statSaved").text(saved.length);
      $("#statFavs").text(favs.length);
      $("#statRecent").text(recent.length);
      rail("#profileSaved", saved, 'No saved cafés yet. <a href="index.html">Browse the map</a>');
      rail("#profileFavs", favs, "Mark cafés as favourites from their page.");
      rail("#profileRecent", recent, "Cafés you open will show up here.");
      $(".clear-recent").prop("hidden", !recent.length);
    }
    function renderPrefs() {
      var prefs = Store.prefs();
      // Only preferences that match at least one café (tag more cafés in data/cafes.js to unlock more)
      $("#prefChips").html(availableFilters().filter(function (f) { return f.key !== "all" && f.key !== "saved"; }).map(function (f) {
        var on = prefs.indexOf(f.key) > -1;
        return '<button type="button" class="chip' + (on ? " active" : "") + '" data-pref="' + f.key + '" aria-pressed="' + on + '"><i class="bi ' + f.icon + '"></i>' + f.label + "</button>";
      }).join(""));
    }
    renderHeader(); renderLists(); renderPrefs();

    // One favourite type: the Home map opens with that filter
    $("#prefChips").on("click", "[data-pref]", function () {
      var key = $(this).data("pref");
      var on = Store.prefs()[0] !== key;
      Store.setPref(on ? key : null);
      renderPrefs();
      toast(on ? "Your Home map will open on " + $(this).text() : "Home map will show everything");
    });
    $(document).on("cafe:saved", function () { setTimeout(renderLists, 250); });
    $(".clear-recent, #clearRecent").on("click", function (e) { e.preventDefault(); Store.clearRecent(); renderLists(); toast("Recently viewed cleared"); });

    var modal = window.bootstrap ? new bootstrap.Modal(document.getElementById("editProfile")) : null;
    $("[data-edit-profile]").on("click", function () {
      var p = Store.profile();
      $("#editName").val(p.name);
      $("#editBio").val(p.bio);
      modal && modal.show();
    });
    $("#editForm").on("submit", function (e) {
      e.preventDefault();
      var name = $.trim($("#editName").val());
      if (!name) { $("#editName").trigger("focus"); return; }
      Store.setProfile({ name: name, bio: $.trim($("#editBio").val()) });
      renderHeader();
      modal && modal.hide();
      toast("Profile updated");
    });
    $("#resetAll").on("click", function () {
      if (confirm("Reset Cafe Finder? This clears your saved cafés, favourites, history and profile on this device.")) {
        Store.reset(); renderHeader(); renderLists(); renderPrefs(); toast("Everything reset");
      }
    });
  };

  /* ---------- Shared with map.js ---------- */
  var CF = window.CF = {
    cafes: CAFES, byId: byId, esc: esc, art: art, saveBtn: saveBtn, street: street, city: city,
    cardHTML: cardHTML, distanceKm: distanceKm, fmtDist: fmtDist,
    directionsUrl: directionsUrl, mapsUrl: mapsUrl, Store: Store, param: param, toast: toast,
    matchesFilter: matchesFilter, matchesQuery: matchesQuery, availableFilters: availableFilters,
    chipsHTML: chipsHTML, revealActiveChip: revealActiveChip, sortCafes: sortCafes,
    tiles: function () {
      // OpenStreetMap tiles — free, no API key (softened with a CSS filter in style.css)
      return L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
      });
    },
    // The original map pin, in berry
    pinIcon: function (saved) {
      return L.divIcon({ className: "pin-wrap", html: '<i class="bi bi-geo-alt-fill pin' + (saved ? " saved" : "") + '"></i>', iconSize: [30, 30], iconAnchor: [15, 30], tooltipAnchor: [0, -26] });
    }
  };

  /* ---------- Boot ---------- */
  $(function () {
    var page = $("body").data("page");
    renderNav(page === "cafe" ? "find" : page);
    bindGlobal();
    if (Pages[page]) Pages[page]();
  });
})(jQuery);
