/* =========================================================
   Café Finder — shared app logic (jQuery)
   Each page sets <body data-page="..."> and this file renders
   the navigation and runs that page's setup.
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
    try {
      var data = JSON.parse(localStorage.getItem(STORE_KEY)) || {};
      return $.extend(true, {}, defaults, data);
    } catch (e) {
      return $.extend(true, {}, defaults);
    }
  }
  var state = load();
  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* private mode */ }
  }

  // Drop ids that no longer exist in the data file
  function clean(list) { return list.filter(function (id) { return !!byId(id); }); }

  var Store = {
    isSaved: function (id) { return state.saved.indexOf(id) > -1; },
    isFav: function (id) { return state.favs.indexOf(id) > -1; },
    toggle: function (listName, id) {
      var list = state[listName];
      var i = list.indexOf(id);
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
    togglePref: function (key) { return Store.toggle("prefs", key); },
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
    // "Inside R&D, 241 Spadina Ave., ..." → use the part with a street number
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

  function placeQuery(c) { return c.address ? c.name + ", " + c.address.replace(/\s*\(.*?\)/, "") : c.lat + "," + c.lng; }
  function directionsUrl(c) {
    return "https://www.google.com/maps/dir/?api=1&destination=" + encodeURIComponent(placeQuery(c));
  }
  function mapsUrl(c) {
    return "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(placeQuery(c));
  }

  // Photo if we have one, otherwise a soft generated artwork (never a stock photo of another café)
  function art(c, cls) {
    var t = mainTag(c);
    if (c.photo) {
      return '<div class="cafe-art ' + (cls || "") + '"><img src="' + esc(c.photo) + '" alt="' + esc(c.name) + '" loading="lazy"></div>';
    }
    var letter = c.name.replace(/^[^A-Za-z0-9]+/, "").charAt(0).toUpperCase();
    return '<div class="cafe-art art-' + t + " " + (cls || "") + '" aria-hidden="true"><div class="art">' +
      '<span class="art-letter">' + esc(letter) + '</span><i class="bi ' + TAG_ICON[t] + ' art-icon"></i></div></div>';
  }

  function saveBtn(c) {
    var on = Store.isSaved(c.id);
    return '<button class="save-btn' + (on ? " on" : "") + '" data-save="' + esc(c.id) + '" aria-pressed="' + on + '" aria-label="' +
      (on ? "Remove " : "Save ") + esc(c.name) + '"><i class="bi ' + (on ? "bi-bookmark-fill" : "bi-bookmark") + '"></i></button>';
  }

  var TAG_LABELS = { tea: "Tea", matcha: "Matcha" };
  function tagLabel(t) {
    return TAG_LABELS[t] || (FILTERS.filter(function (f) { return f.key === t; })[0] || {}).label || t;
  }

  function cardHTML(c, i) {
    return '<article class="cafe-card" data-id="' + esc(c.id) + '" style="animation-delay:' + Math.min(i || 0, 12) * 30 + 'ms">' +
      art(c) + saveBtn(c) +
      '<div class="cafe-card-body"><h3>' + esc(c.name) + '</h3>' +
      '<div class="meta">' + esc(c.category) + ' · ' + esc(street(c)) + '</div></div>' +
      '<a class="stretched" href="cafe.html?id=' + encodeURIComponent(c.id) + '"><span class="visually-hidden">View ' + esc(c.name) + '</span></a>' +
      '</article>';
  }

  function distanceKm(a, b) {
    var R = 6371, toRad = Math.PI / 180;
    var dLat = (b.lat - a.lat) * toRad, dLng = (b.lng - a.lng) * toRad;
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(a.lat * toRad) * Math.cos(b.lat * toRad) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.asin(Math.sqrt(h));
  }

  /* ---------- Filters & search ---------- */
  // "tags" filters only show up when at least one café in the data has that tag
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

  function matchesFilter(c, key) {
    if (!key || key === "all") return true;
    if (key === "saved") return Store.isSaved(c.id);
    var f = FILTERS.filter(function (x) { return x.key === key; })[0];
    var tags = (f && f.tags) || [key];
    return tags.some(function (t) { return c.tags.indexOf(t) > -1; });
  }
  function norm(s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, ""); }
  function matchesQuery(c, q) {
    if (!q) return true;
    var hay = norm([c.name, c.address, c.category, c.tags.map(tagLabel).join(" ")].join(" "));
    return norm(q).split(/\s+/).every(function (w) { return hay.indexOf(w) > -1; });
  }
  function availableFilters() {
    return FILTERS.filter(function (f) {
      if (f.key === "all" || f.key === "saved") return true;
      return CAFES.some(function (c) { return matchesFilter(c, f.key); });
    });
  }
  function revealActiveChip($chips) {
    var el = $chips.find(".chip.active")[0];
    if (el && el.offsetLeft + el.offsetWidth > $chips[0].clientWidth) {
      $chips[0].scrollLeft = el.offsetLeft - 16;
    }
  }
  function chipsHTML(active) {
    return availableFilters().map(function (f) {
      return '<button type="button" class="chip' + (f.key === active ? " active" : "") + '" data-filter="' + f.key + '" aria-pressed="' + (f.key === active) + '">' +
        '<i class="bi ' + f.icon + '"></i>' + f.label + '</button>';
    }).join("");
  }
  function sortCafes(list) {
    return list.slice().sort(function (a, b) {
      if (!!b.photo !== !!a.photo) return b.photo ? 1 : -1;
      var bare = function (s) { return s.replace(/^[^A-Za-z]+/, ""); };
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

  /* ---------- Navigation ---------- */
  var NAV = [
    { key: "home", label: "Home", href: "index.html", icon: "bi-house", iconOn: "bi-house-fill" },
    { key: "explore", label: "Explore", href: "explore.html", icon: "bi-compass", iconOn: "bi-compass-fill" },
    { key: "map", label: "Map", href: "findcafe.html", icon: "bi-map", iconOn: "bi-map-fill" },
    { key: "saved", label: "Saved", href: "saved.html", icon: "bi-bookmark", iconOn: "bi-bookmark-fill" },
    { key: "profile", label: "Profile", href: "profile.html", icon: "bi-person", iconOn: "bi-person-fill" }
  ];

  function renderNav(page) {
    var top = '<header class="topbar"><div class="topbar-inner">' +
      '<a class="brand" href="index.html"><span class="brand-mark"><i class="bi bi-cup-hot"></i></span><span>Café <em>Finder</em></span></a>' +
      '<nav class="topnav" aria-label="Main">' + NAV.map(function (n) {
        return '<a href="' + n.href + '"' + (n.key === page ? ' class="active" aria-current="page"' : "") + ">" + n.label + "</a>";
      }).join("") + "</nav>" +
      '<a class="topbar-avatar" href="profile.html" aria-label="Your profile"><img src="circle.png" alt=""></a>' +
      "</div></header>";
    var tabs = '<nav class="tabbar" aria-label="Main">' + NAV.map(function (n) {
      var on = n.key === page;
      return '<a href="' + n.href + '"' + (on ? ' class="active" aria-current="page"' : "") + '><i class="bi ' + (on ? n.iconOn : n.icon) + '"></i>' + n.label + "</a>";
    }).join("") + "</nav>";
    $("body").prepend(top).append(tabs);
  }

  /* ---------- Global interactions ---------- */
  function bindGlobal() {
    // Save / unsave from any card, list row or preview
    $(document).on("click", "[data-save]", function (e) {
      e.preventDefault();
      e.stopPropagation();
      var id = $(this).attr("data-save");
      var c = byId(id);
      var on = Store.toggle("saved", id);
      $('[data-save="' + id + '"]').each(function () {
        var $b = $(this);
        $b.toggleClass("on", on).attr("aria-pressed", on).attr("aria-label", (on ? "Remove " : "Save ") + c.name);
        $b.find("i").attr("class", "bi " + (on ? "bi-bookmark-fill" : "bi-bookmark"));
        $b.removeClass("pop");
        void this.offsetWidth; // restart animation
        if (on) $b.addClass("pop");
      });
      toast(on ? "Saved " + c.name : "Removed from saved");
      $(document).trigger("cafe:saved", [id, on]);
    });

    // Search fields: show clear button
    $(document).on("input", ".search input", function () {
      $(this).closest(".search").toggleClass("has-value", !!this.value);
    });
    $(document).on("click", ".search-clear", function () {
      var $i = $(this).closest(".search").find("input");
      $i.val("").trigger("input").trigger("focus");
    });
  }

  /* =========================================================
     Pages
     ========================================================= */
  var Pages = {};

  /* ---------- Home ---------- */
  Pages.home = function () {
    var p = Store.profile();
    var h = new Date().getHours();
    var part = h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
    $("#greeting").text(part + ", " + p.name.split(" ")[0]);

    $("#homeSearch").on("submit", function (e) {
      e.preventDefault();
      var q = $.trim($(this).find("input").val());
      location.href = "explore.html" + (q ? "?q=" + encodeURIComponent(q) : "");
    });

    // Quick categories with live counts
    var cats = [
      { key: "coffee", label: "Coffee", icon: "bi-cup-hot", cls: "art-coffee" },
      { key: "matcha", label: "Matcha & tea", icon: "bi-flower1", cls: "art-matcha" },
      { key: "pastries", label: "Pastries", icon: "bi-cake2", cls: "art-pastries" },
      { key: "games", label: "Board games", icon: "bi-dice-5", cls: "art-games" }
    ];
    $("#quickCats").html(cats.map(function (k) {
      var n = CAFES.filter(function (c) { return matchesFilter(c, k.key); }).length;
      return '<a class="quick-cat ' + k.cls + '" href="explore.html?filter=' + k.key + '"><i class="bi ' + k.icon + '"></i>' +
        "<div><strong>" + k.label + "</strong><span>" + n + " places</span></div></a>";
    }).join(""));

    // For you (based on profile preferences) or picks from the list
    var prefs = Store.prefs();
    var picks = prefs.length
      ? CAFES.filter(function (c) { return prefs.some(function (k) { return matchesFilter(c, k); }); })
      : CAFES;
    $("#picksTitle").text(prefs.length ? "Picked for you" : "From your collection");
    $("#picksSub").text(prefs.length ? "Based on your preferences" : "");
    $("#picks").html(sortCafes(picks).slice(0, 10).map(cardHTML).join(""));

    $("#sweets").html(sortCafes(CAFES.filter(function (c) { return matchesFilter(c, "pastries"); })).slice(0, 10).map(cardHTML).join(""));

    var recent = Store.recent();
    if (recent.length) {
      $("#recentSection").prop("hidden", false);
      $("#recent").html(recent.map(cardHTML).join(""));
    }

    $("#cafeCount").text(CAFES.length);

    // Small, non-interactive map preview
    if (window.L && $("#teaserMap").length) {
      var m = L.map("teaserMap", { zoomControl: false, attributionControl: false, dragging: false, scrollWheelZoom: false,
        doubleClickZoom: false, boxZoom: false, keyboard: false, touchZoom: false, tap: false });
      CF.tiles().addTo(m);
      var pts = CAFES.map(function (c) {
        L.marker([c.lat, c.lng], { icon: CF.pinIcon(false), keyboard: false, interactive: false }).addTo(m);
        return [c.lat, c.lng];
      });
      m.setView([43.6555, -79.392], 13);
      void pts;
    }
  };

  /* ---------- Explore ---------- */
  Pages.explore = function () {
    var q = param("q") || "";
    var filter = param("filter") || "all";
    if (!availableFilters().some(function (f) { return f.key === filter; })) filter = "all";

    var $input = $("#exploreSearch input").val(q).trigger("input");
    var $chips = $("#exploreChips");

    var firstRender = true;
    function render() {
      var scroll = $chips.scrollLeft();
      $chips.html(chipsHTML(filter));
      if (firstRender) { revealActiveChip($chips); firstRender = false; } else $chips.scrollLeft(scroll);
      var list = sortCafes(CAFES.filter(function (c) { return matchesFilter(c, filter) && matchesQuery(c, q); }));
      $("#resultCount").text(list.length + (list.length === 1 ? " café" : " cafés") + (q ? " matching “" + q + "”" : ""));
      if (!list.length) {
        $("#exploreGrid").html('<div class="empty" style="grid-column:1/-1"><i class="bi bi-cup"></i><h3>No cafés found</h3>' +
          (filter === "saved" && !q ? "You haven't saved any cafés yet." : "Try a different search or filter.") +
          ' <a href="explore.html">Clear all</a></div>');
      } else {
        $("#exploreGrid").html(list.map(cardHTML).join(""));
      }
      var url = new URL(location.href);
      q ? url.searchParams.set("q", q) : url.searchParams.delete("q");
      filter !== "all" ? url.searchParams.set("filter", filter) : url.searchParams.delete("filter");
      history.replaceState(null, "", url);
    }

    var t;
    $input.on("input", function () {
      clearTimeout(t);
      var v = this.value;
      t = setTimeout(function () { q = $.trim(v); render(); }, 120);
    });
    $("#exploreSearch").on("submit", function (e) { e.preventDefault(); });
    $chips.on("click", "[data-filter]", function () { filter = $(this).data("filter"); render(); });
    $(document).on("cafe:saved", function () { if (filter === "saved") render(); });
    render();
  };

  /* ---------- Café detail ---------- */
  Pages.cafe = function () {
    var c = byId(param("id"));
    var $root = $("#cafeRoot");
    if (!c) {
      $root.html('<div class="empty" style="margin-top:40px"><i class="bi bi-cup"></i><h3>Café not found</h3>This café may have been removed. <a href="explore.html">Browse all cafés</a></div>');
      return;
    }
    document.title = c.name + " · Café Finder";
    Store.addRecent(c.id);

    var saved = Store.isSaved(c.id), fav = Store.isFav(c.id);
    var about = c.description ||
      (c.category + " on " + street(c) + (city(c) !== "Toronto" ? " in " + city(c) : "") + ". Saved from your Google Maps collection.");
    var html =
      '<div class="detail-hero">' + art(c) +
      '<button class="detail-back" id="backBtn"><i class="bi bi-chevron-left"></i>Back</button></div>' +
      '<div class="detail-grid"><div>' +
        '<div class="detail-title"><span class="eyebrow">' + esc(c.category) + "</span><h1>" + esc(c.name) + "</h1>" +
        '<div class="meta"><span><i class="bi bi-geo-alt"></i> ' + esc(street(c)) + ", " + esc(city(c)) + "</span></div>" +
        '<div class="tags">' + c.tags.map(function (t) { return '<span class="tag' + (t === "matcha" ? " sage" : "") + '">' + esc(tagLabel(t)) + "</span>"; }).join("") + "</div></div>" +
        '<div class="detail-actions">' +
          '<a class="btn-cafe" href="' + directionsUrl(c) + '" target="_blank" rel="noopener"><i class="bi bi-sign-turn-right"></i>Directions</a>' +
          '<button class="btn-cafe ghost' + (saved ? " on" : "") + '" id="detailSave"><i class="bi ' + (saved ? "bi-bookmark-fill" : "bi-bookmark") + '"></i><span>' + (saved ? "Saved" : "Save") + "</span></button>" +
          '<button class="btn-cafe ghost' + (fav ? " on" : "") + '" id="detailFav"><i class="bi ' + (fav ? "bi-heart-fill" : "bi-heart") + '"></i><span>' + (fav ? "Favourite" : "Favourite") + "</span></button>" +
          '<a class="btn-cafe ghost" href="findcafe.html?cafe=' + encodeURIComponent(c.id) + '"><i class="bi bi-map"></i>View on map</a>' +
        "</div>" +
        '<section class="detail-section"><h2>About</h2><p>' + esc(about) + "</p></section>" +
        (c.gallery && c.gallery.length ? '<section class="detail-section"><h2>Photos</h2><div class="photo-strip">' +
          c.gallery.map(function (src) { return '<img src="' + esc(src) + '" alt="Photo at ' + esc(c.name) + '" loading="lazy">'; }).join("") + "</div></section>" : "") +
      "</div><aside>" +
        '<div class="info-card">' +
          '<div class="info-row"><i class="bi bi-geo-alt"></i><div><div class="label">Address</div>' + (c.address ? esc(c.address) : "Not listed — see Google Maps") + "</div></div>" +
          '<div class="info-row"><i class="bi bi-clock"></i><div><div class="label">Hours</div>' +
            (c.hours ? esc(c.hours) : '<a href="' + mapsUrl(c) + '" target="_blank" rel="noopener">Check live hours on Google Maps</a>') + "</div></div>" +
          (c.website ? '<div class="info-row"><i class="bi ' + (/instagram/.test(c.website) ? "bi-instagram" : "bi-globe2") + '"></i><div><div class="label">' +
            (/instagram/.test(c.website) ? "Instagram" : "Website") + '</div><a href="' + esc(c.website) + '" target="_blank" rel="noopener">' +
            esc(c.website.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")) + "</a></div></div>" : "") +
          '<div class="info-row"><i class="bi bi-box-arrow-up-right"></i><div><div class="label">Google Maps</div><a href="' + mapsUrl(c) + '" target="_blank" rel="noopener">Open listing</a></div></div>' +
          '<div id="miniMap" role="img" aria-label="Map showing ' + esc(c.name) + '"></div>' +
        "</div>" +
      "</aside></div>" +
      '<section class="section"><div class="section-head"><h2>Nearby cafés</h2><a href="findcafe.html?cafe=' + encodeURIComponent(c.id) + '">Open map</a></div>' +
      '<div class="rail" id="nearby"></div></section>';
    $root.html(html);

    var nearby = CAFES.filter(function (x) { return x.id !== c.id; })
      .map(function (x) { return { c: x, d: distanceKm(c, x) }; })
      .sort(function (a, b) { return a.d - b.d; }).slice(0, 8);
    $("#nearby").html(nearby.map(function (n, i) {
      return cardHTML(n.c, i).replace('<div class="meta">', '<div class="meta">' + (n.d < 1 ? Math.round(n.d * 1000) + " m" : n.d.toFixed(1) + " km") + " · ");
    }).join(""));

    $("#backBtn").on("click", function () {
      if (document.referrer && new URL(document.referrer).origin === location.origin && history.length > 1) history.back();
      else location.href = "explore.html";
    });

    function toggleBtn($b, listName, iconOn, iconOff, label, msgOn, msgOff) {
      var on = Store.toggle(listName, c.id);
      $b.toggleClass("on", on).find("i").attr("class", "bi " + (on ? iconOn : iconOff));
      $b.find("i").removeClass("pop");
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
      var m = L.map("miniMap", { zoomControl: false, scrollWheelZoom: false, dragging: !L.Browser.mobile, attributionControl: true })
        .setView([c.lat, c.lng], 16);
      CF.tiles().addTo(m);
      L.marker([c.lat, c.lng], { icon: CF.pinIcon(true), keyboard: false }).addTo(m)
        .on("click", function () { location.href = "findcafe.html?cafe=" + encodeURIComponent(c.id); });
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
      if (!list.length) {
        $("#savedGrid").html('<div class="empty" style="grid-column:1/-1"><i class="bi ' + (tab === "saved" ? "bi-bookmark" : "bi-heart") + '"></i>' +
          "<h3>" + (tab === "saved" ? "Nothing saved yet" : "No favourites yet") + "</h3>" +
          (tab === "saved" ? "Tap the bookmark on any café to keep it here." : "Open a café and tap Favourite for the ones you love.") +
          ' <a href="explore.html">Explore cafés</a></div>');
      } else {
        $("#savedGrid").html(list.map(cardHTML).join(""));
      }
      var url = new URL(location.href);
      tab === "favs" ? url.searchParams.set("tab", "favs") : url.searchParams.delete("tab");
      history.replaceState(null, "", url);
    }
    $(".seg").on("click", "button", function () { tab = $(this).data("tab"); render(); });
    $(document).on("cafe:saved", function () { setTimeout(render, 250); });
    render();
  };

  /* ---------- Profile ---------- */
  Pages.profile = function () {
    function renderHeader() {
      var p = Store.profile();
      var h = new Date().getHours();
      $("#profileHello").text(h < 12 ? "Good morning ☀︎" : h < 18 ? "Good afternoon" : "Good evening ☾");
      $("#profileName").text(p.name);
      $("#profileBio").text(p.bio || "Add a short note about your café taste.");
    }
    function rail(sel, list, emptyMsg) {
      $(sel).html(list.length ? list.map(cardHTML).join("") :
        '<div class="empty" style="grid-column:1/-1;width:100%">' + emptyMsg + "</div>");
    }
    function renderLists() {
      var saved = Store.saved(), favs = Store.favs(), recent = Store.recent();
      $("#statSaved").text(saved.length);
      $("#statFavs").text(favs.length);
      $("#statRecent").text(recent.length);
      rail("#profileSaved", saved, 'No saved cafés yet. <a href="explore.html">Start exploring</a>');
      rail("#profileFavs", favs, "Mark cafés as favourites from their page.");
      rail("#profileRecent", recent, "Cafés you open will show up here.");
      $("#profileRecent").closest("section").find(".clear-recent").prop("hidden", !recent.length);
    }
    function renderPrefs() {
      var prefs = Store.prefs();
      // Only offer preferences that match at least one café (tag more cafés in data/cafes.js to unlock more)
      var opts = availableFilters().filter(function (f) { return f.key !== "all" && f.key !== "saved"; });
      $("#prefChips").html(opts.map(function (f) {
        var on = prefs.indexOf(f.key) > -1;
        return '<button type="button" class="chip' + (on ? " active" : "") + '" data-pref="' + f.key + '" aria-pressed="' + on + '"><i class="bi ' + f.icon + '"></i>' + f.label + "</button>";
      }).join(""));
    }

    renderHeader(); renderLists(); renderPrefs();

    $("#prefChips").on("click", "[data-pref]", function () {
      var on = Store.togglePref($(this).data("pref"));
      $(this).toggleClass("active", on).attr("aria-pressed", on);
      toast(on ? "Preference added — see Home for picks" : "Preference removed");
    });

    $(document).on("cafe:saved", function () { setTimeout(renderLists, 250); });
    $(".clear-recent, #clearRecent").on("click", function () { Store.clearRecent(); renderLists(); toast("Recently viewed cleared"); });

    var modalEl = document.getElementById("editProfile");
    var modal = window.bootstrap ? new bootstrap.Modal(modalEl) : null;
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
      if (confirm("Reset Café Finder? This clears your saved cafés, favourites, history and profile on this device.")) {
        Store.reset(); renderHeader(); renderLists(); renderPrefs(); toast("Everything reset");
      }
    });
  };

  /* ---------- Shared map helpers (used by home, café and map pages) ---------- */
  var CF = window.CF = {
    cafes: CAFES, byId: byId, esc: esc, art: art, saveBtn: saveBtn, street: street, city: city,
    directionsUrl: directionsUrl, mapsUrl: mapsUrl, Store: Store, param: param, toast: toast,
    matchesFilter: matchesFilter, matchesQuery: matchesQuery, availableFilters: availableFilters,
    chipsHTML: chipsHTML, sortCafes: sortCafes,
    tiles: function () {
      // OpenStreetMap tiles — free, no API key (warmed up with a CSS filter in style.css)
      return L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
      });
    },
    pinIcon: function (saved) {
      return L.divIcon({ className: "pin-wrap", html: '<div class="pin' + (saved ? " saved" : "") + '"></div>', iconSize: [18, 18], iconAnchor: [9, 9] });
    }
  };

  /* ---------- Boot ---------- */
  $(function () {
    var page = $("body").data("page");
    renderNav(page === "cafe" ? "explore" : page);
    bindGlobal();
    if (Pages[page]) Pages[page]();
  });
})(jQuery);
