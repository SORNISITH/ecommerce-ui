// Package ecommerceui:
//
//	ui := ecommerceui.New(ecommerceui.Config{Router: r, API: "/api/shop", LoginURL: "/login"})
//	err := ui.Init()
//
// Routes: GET /shop  GET /shop/:file
// In ecommerce: ecommerce.Config{UI: ecommerceui.New(ecommerceui.Config{Prefix: "/shop", Lang: "km"})}
// Custom: Config{Title: "My shop", CSS: ":root{--primary:#a30}", Texts: map[string]string{"Add to cart": "Buy"}}
package ecommerceui

import (
	"bytes"
	"crypto/sha256"
	"embed"
	"encoding/json"
	"errors"
	"fmt"
	"html/template"
	"maps"
	"net/http"
	"slices"
	"strings"

	"github.com/gin-gonic/gin"
)

//go:embed web
var webFS embed.FS

//go:embed web/bar.js
var bar []byte

// barVersion [Private]: in the address of bar.js, so browsers keep the file and the bar is complete at once.
var barVersion = fmt.Sprintf("%x", sha256.Sum256(bar))[:12]

// sheet [Private]: in every page, Firefox shows a page without style while it waits for a file.
//
//go:embed web/page.css
var sheet string

var pageTemplate = template.Must(template.ParseFS(webFS, "web/page.html"))

// Config [Public]: settings and dependencies.
type Config struct {
	Router gin.IRouter // not needed with ecommerce.Config{UI: ui}
	// Prefix: "/shop" (default)
	Prefix string
	// API: "/api/shop" (default)
	API string
	// LoginURL: "/login" -> sign-in link
	LoginURL string
	// HomeURL: "/" -> link to the rest of the app
	HomeURL string
	// Links: []ecommerceui.Link{{Name: "Auctions", URL: "/auctions"}} -> more links on top
	Links []Link
	// Account: []ecommerceui.Link{{Name: "My profile", URL: "/profile"}} -> more links in the account menu
	Account []Link
	// AccountURL: "/account" -> link to the account page
	AccountURL string
	// LogoutURL: "/api/logout" -> sign-out button
	LogoutURL string
	// Title: "Shop" (default)
	Title string
	// Lang: "en" (default) | "km" | "vi" | "zh"
	Lang string
	// Languages: []ecommerceui.Language{{Code: "en", Name: "English"}, {Code: "km", Name: "ខ្មែរ"}} -> a list to choose, needs LangAPI and one module for each language, see lang.Pages of lang-api
	Languages []Language
	// LangAPI: "/api/lang" of lang-api, gets {"lang": "km"}
	LangAPI string
	// Texts: {"Add to cart": "Buy"} -> changes a text, the key is the English one
	Texts map[string]string
	// Files: "/api/files" -> upload images and show small ones with file-api
	Files string
	// Addresses: "/api/addresses" -> choose a saved address of address-api
	Addresses string
	// Me: "/api/users/me" of user-api -> name and phone are filled in at the checkout
	Me string
	// IDCheck: "/api/members/check" of member-api -> the checkout first asks for an ID document; your server must refuse the order too
	IDCheck string
	// BellURL: "/api/notify/bell.js" of notify-api -> the bell with the news of a signed-in person
	Bottom  template.HTML // bottom, err := storefrontui.Bottom(config): the bar at the bottom of a phone, not on the staff pages
	BellURL string
	// IDPage: "/profile" -> where the user sends it, gets ?back=/shop
	IDPage string
	// MapURL: "/map/pin.js" of map-ui -> button "Pin location" at the checkout
	MapURL string
	// Places: map[string][2]float64{"Phnom Penh": {11.556, 104.928}} -> a pin on the map chooses the nearest of Provinces
	Places map[string][2]float64
	// Coupons: "/api/coupons" -> coupon page for the owner and a coupon field at the checkout (order.Data["coupon"])
	Coupons string
	// Invoices: "/api/shop/invoices" -> link to the PDF of an order, {Invoices}/{order ID}
	Invoices string
	// Store: "/" -> products and categories open on the pages of storefront-ui
	Store string
	// Sellers: "/api/sellers/shops" -> the cart has one part for each shop of seller-api, GET {Sellers}/{seller ID}
	Sellers string
	// OwnCash: true -> things without a seller are only paid in cash
	OwnCash bool
	// Provinces: []string{"Phnom Penh", "Kandal"} -> a list at the checkout; nil -> a text field
	Provinces []string
	// Phone: "/api/shop/phone" -> an order answered with 428 asks for a code: POST {Phone}/start {"phone"} gives {"id", "link"}, POST {Phone} {"id", "code"} gives {"phone"}
	Phone string
	// People: "/u/" -> a seller sees the public page of a buyer, the user ID is added
	People string
	// Got: "/api/shop/got" -> asks the buyer of a cancelled order: GET {Got}/{order ID} gives {"ask": true}, POST saves {"got": true}
	Got string
	// Couriers: []ecommerceui.Courier{{Name: "DHL", URL: "https://www.dhl.com/en/express/tracking.html?AWB={number}"}}
	Couriers []Courier
	// Excel: "/api/shop/admin/excel" -> GET gives the products as a file, POST changes them with a file
	Excel string
	// ExcelCheck: "/wasm/excelcheck.js" -> a script with check({name, currency}, file), {"rows": 12, "problems": ["A1: wrong price"]}: looks at the file before it is sent
	ExcelCheck string
	// StaffPath: "/admin/shop" -> a second address with only the manage pages, asks Rights with ?staff=1
	StaffPath string
	// Rights: "/api/rights" -> JSON list of the manage pages of this user: ["orders", "products", {"name": "Visitors", "url": "/admin/visits"}]
	Rights string
	// Extra: []string{"gift"} -> more fields at the checkout, sent as data of the order
	Extra []string
	// Theme: "auto" (default) | "light" | "dark"
	Theme string
	// Scale: 1.5 (default) -> size of everything, 0.5 to 3; small screens keep 1
	Scale float64
	// CSS: ":root{--primary:#a30}" -> added to the page
	CSS string
}

// Language [Public]: one language to choose.
type Language struct {
	Code string // "km"
	Name string // "ខ្មែរ"
	Flag string // "/flags/km.svg", a small picture 3:2; "" -> none
}

// Link [Public]: one link on top of the page.
type Link struct{ Name, URL string }

// Courier [Public]: a delivery company, {number} in URL is the tracking number; "" -> no link.
type Courier struct {
	Name string `json:"name"`
	URL  string `json:"url"`
}

// Host [Public]: settings from ecommerce; used for empty Config fields.
type Host struct {
	Prefix, API, LoginURL string
	Currency              string              // "USD"
	Online                bool                // true -> online payment is offered
	Admin                 bool                // true -> the admin routes exist
	Flow                  map[string][]string // {"pending": {"packed", "cancelled"}}
	Conditions            []string            // []string{"new", "used"}
}

// Module [Public]: shop pages.
type Module struct{ config Config }

// New [Public]: creates the module.
func New(config Config) *Module { return &Module{config: config} }

// Init [Public]: mounts the page.
func (m *Module) Init() error {
	if m.config.Router == nil {
		return errors.New("ecommerce-ui: Router is required")
	}
	return m.Mount(m.config.Router, Host{Admin: true})
}

// Mount [Public]: mounts the page with the settings of ecommerce.
func (m *Module) Mount(router gin.IRouter, host Host) error {
	c := m.config
	for _, f := range []struct {
		field          *string
		host, fallback string
	}{
		{&c.Prefix, host.Prefix, "/shop"},
		{&c.API, host.API, "/api/shop"},
		{&c.LoginURL, host.LoginURL, ""},
		{&c.Title, "", "Shop"},
		{&c.Lang, "", "en"},
		{&c.Theme, "", "auto"},
		{&host.Currency, "", "USD"},
	} {
		if *f.field == "" {
			*f.field = f.host
		}
		if *f.field == "" {
			*f.field = f.fallback
		}
	}
	c.Prefix = strings.TrimRight(c.Prefix, "/")
	if c.Scale == 0 {
		c.Scale = 1.5
	}
	if c.Theme != "auto" && c.Theme != "light" && c.Theme != "dark" {
		return fmt.Errorf("ecommerce-ui: unknown Theme %q", c.Theme)
	}
	if !(c.Scale >= 0.5 && c.Scale <= 3) {
		return errors.New("ecommerce-ui: Scale must be 0.5 to 3")
	}
	if len(c.Languages) > 0 && c.LangAPI == "" {
		return errors.New("ecommerce-ui: Languages needs LangAPI")
	}
	if c.Coupons != "" && !slices.Contains(c.Extra, "coupon") {
		c.Extra = append(slices.Clone(c.Extra), "coupon")
	}
	texts := map[string]string{}
	if c.Lang != "en" {
		source, err := webFS.ReadFile("web/" + c.Lang + ".json")
		if err != nil {
			return fmt.Errorf("ecommerce-ui: unknown Lang %q", c.Lang)
		}
		if err := json.Unmarshal(source, &texts); err != nil {
			return fmt.Errorf("ecommerce-ui: %s.json: %w", c.Lang, err)
		}
	}
	maps.Copy(texts, c.Texts)
	text := func(key string) string {
		if t := texts[key]; t != "" {
			return t
		}
		return key
	}
	base := basePath(router) + c.Prefix
	var page bytes.Buffer
	c.Links, c.Account = slices.Clone(c.Links), slices.Clone(c.Account)
	for _, links := range [][]Link{c.Links, c.Account} {
		for i := range links {
			links[i].Name = text(links[i].Name)
		}
	}
	staffRights := c.Rights
	if staffRights != "" {
		staffRights += "?staff=1"
	}
	data := map[string]any{
		"Config": c, "BarVersion": barVersion, "CSS": template.CSS(sheet + c.CSS), "Base": base,
		"Language": text("Language"), "Search": text("Search"), "Cart": text("Cart"), "Orders": text("Orders"), "Saved": text("Saved"), "Manage": text("Manage"), "Skip": text("Go to the content"), "Home": text("Home"), "Account": text("Account"), "SignIn": text("Sign in"), "SignOut": text("Sign out"),
		"Settings": map[string]any{
			"api": c.API, "login": c.LoginURL, "lang": c.Lang, "lang_api": c.LangAPI, "files": c.Files, "addresses": c.Addresses, "me": c.Me, "id_check": c.IDCheck, "id_page": c.IDPage, "places": c.Places, "map_url": c.MapURL, "coupons": c.Coupons, "invoices": c.Invoices, "store": c.Store, "rights": c.Rights, "sellers": c.Sellers, "own_cash": c.OwnCash, "provinces": c.Provinces, "couriers": c.Couriers, "phone": c.Phone, "got": c.Got, "people": c.People, "excel": c.Excel, "excel_check": c.ExcelCheck, "extra": c.Extra, "texts": texts,
			"currency": host.Currency, "online": host.Online, "admin": host.Admin, "flow": host.Flow, "conditions": host.Conditions,
		},
	}
	if err := pageTemplate.Execute(&page, data); err != nil {
		return fmt.Errorf("ecommerce-ui: %w", err)
	}
	if c.StaffPath != "" && host.Admin {
		var staff bytes.Buffer
		settings := maps.Clone(data["Settings"].(map[string]any))
		settings["staff"], settings["rights"] = true, staffRights
		data["Settings"], data["Staff"] = settings, true
		if err := pageTemplate.Execute(&staff, data); err != nil {
			return fmt.Errorf("ecommerce-ui: %w", err)
		}
		router.GET(c.StaffPath, func(g *gin.Context) { g.Data(http.StatusOK, "text/html; charset=utf-8", staff.Bytes()) })
	}
	router.GET(c.Prefix, func(g *gin.Context) { g.Data(http.StatusOK, "text/html; charset=utf-8", page.Bytes()) })
	router.GET(c.Prefix+"/:file", serveFile)
	return nil
}

// serveFile [Route]: GET /shop/:file
func serveFile(c *gin.Context) {
	name := c.Param("file")
	if name != "page.js" && name != "admin.js" && name != "bar.js" && name != "page.css" {
		c.Status(http.StatusNotFound)
		return
	}
	c.Header("Cache-Control", "no-cache")
	if name == "bar.js" && c.Query("v") == barVersion {
		c.Header("Cache-Control", "public, max-age=31536000, immutable")
	}
	c.FileFromFS("web/"+name, http.FS(webFS))
}

// basePath [Private]: returns the address of a router group, "" for the main router.
func basePath(router gin.IRouter) string {
	if group, ok := router.(interface{ BasePath() string }); ok {
		return strings.TrimRight(group.BasePath(), "/")
	}
	return ""
}
