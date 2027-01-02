# ecommerce-ui: Shop pages for Go

**[Example](https://sornisith.github.io/example/ecommerce-ui)**

Ready pages for a shop: products, search, cart, checkout, orders, and a part for the seller. It talks to the API of `ecommerce`. English and Khmer, light and dark, phone and desktop.

![ecommerce-ui](screenshot.png)

## Configuration

`ecommerce` uses these pages by default. To change them:

```go
ui := ecommerceui.New(ecommerceui.Config{Prefix: "/shop", Title: "My shop", Lang: "km"})
err := ecommerce.New(ecommerce.Config{Router: r, Auth: auth, DB: db.DB, UI: ui /* ... */}).Init()
```

Alone:

```go
err := ecommerceui.New(ecommerceui.Config{Router: r, API: "/api/shop", LoginURL: "/login"}).Init()
```

### Config

| Field | Type | Default |
| --- | --- | --- |
| `Router` | `gin.IRouter` | needed for `Init`, not with `ecommerce.Config{UI: ui}` |
| `Prefix` | `string` | `"/shop"`; in `ecommerce`: `"/api/shop/ui"` |
| `API` | `string` | `"/api/shop"` |
| `LoginURL` | `string` | none; in `ecommerce`: the login page of `auth-api` |
| `LogoutURL` `AccountURL` `HomeURL` | `string` | none; links on top and in the account menu |
| `Account` | `[]Link` | none; more links in the account menu |
| `Title` | `string` | `"Shop"` |
| `Lang` | `string` | `"en"`, `"km"`, `"vi"`, `"zh"` |
| `Languages` `LangAPI` | `[]Language{Code, Name, Flag}` `string` | none; a list to choose, `"/api/lang"` of `lang-api`; one module for each language with `lang.Pages` |
| `Texts` | `map[string]string` | none; changes a text, the key is the English one |
| `Files` | `string` | none; `"/api/files"`: upload and small images with `file-api` |
| `Addresses` | `string` | none; `"/api/addresses"`: saved addresses of `address-api` |
| `Me` | `string` | none; `"/api/users/me"` of `user-api`: name and phone are filled in at the checkout |
| `BellURL` | `string` | none; `"/api/notify/bell.js"`: the bell of `notify-api` |
| `Bottom` | `template.HTML` | none; `bottom, err := storefrontui.Bottom(config)`: bar at the bottom of a phone |
| `IDCheck` `IDPage` | `string` | none; `"/api/members/check"` of `member-api`, `"/profile"`: the checkout first asks for an ID document; refuse the order on your server too |
| `MapURL` | `string` | none; `"/map/pin.js"` of `map-ui`: button "Pin location", the order keeps the place as `address.map` |
| `Places` | `map[string][2]float64` | none; `{"Phnom Penh": {11.556, 104.928}}`: a pin chooses the nearest province |
| `Coupons` | `string` | none; `"/api/coupons"`: coupon page and field at the checkout, `order.Data["coupon"]`, with `coupon-api` |
| `Invoices` | `string` | none; `"/api/shop/invoices"`: link to the PDF of an order |
| `Links` | `[]Link{Name, URL}` | none; more links on top |
| `Store` | `string` | none; `"/"`: products and categories open on the pages of `storefront-ui` |
| `StaffPath` | `string` | none; `"/admin/shop"`: a second address with only the manage pages, without the customer menu; asks `Rights` with `?staff=1` |
| `Rights` | `string` | none; `"/api/rights"`: JSON list of the manage pages of this user: `["orders", "sales", "products", "checks", "categories", "coupons", {"name": "Visitors", "url": "/admin/visits"}]` |
| `Sellers` | `string` | none; `"/api/sellers/shops"` of `seller-api`: one part of the cart and one order for each shop |
| `OwnCash` | `bool` | `false`; `true` = things without a seller are only paid in cash |
| `Provinces` | `[]string` | none = a text field at the checkout |
| `Couriers` | `[]Courier{Name, URL}` | none; `{number}` in `URL` is the tracking number |
| `Phone` | `string` | none; `"/api/shop/phone"`: your routes; an order answered with `428` asks for a code: `POST {Phone}/start` `{"phone"}` gives `{"id", "link"}`, `POST {Phone}` `{"id", "code"}` gives `{"phone"}` |
| `People` | `string` | none; `"/u/"`: link from an order to the public page of the buyer |
| `Got` | `string` | none; `"/api/shop/got"`: asks the buyer of a cancelled order "Did you still get it?": `GET {Got}/{id}` gives `{"ask": true}`, `POST` saves `{"got": true}` |
| `ExcelCheck` | `string` | none; `"/wasm/excelcheck.js"`: a script of `wasm-api` with `check({name, currency}, file)`, shows mistakes before the file is sent |
| `Excel` | `string` | none; `"/api/shop/admin/excel"`: your route, `GET` gives a file with all products, `POST` changes them |
| `Extra` | `[]string` | none; more fields at the checkout |
| `Theme` | `string` | `"auto"`, `"light"`, `"dark"` |
| `Scale` | `float64` | `1.5`; `0.5` to `3`; small screens keep `1` |
| `CSS` | `string` | none; added to the page |

## Custom

```go
ecommerceui.Config{
	CSS:   ":root{--primary:#a33b00}",
	Texts: map[string]string{"Add to cart": "Buy", "coupon": "Coupon code"},
	Extra: []string{"gift"}, // order.Data["gift"] in ecommerce.Config{Quote}
}
```

Colors: `--bg` `--page` `--ink` `--muted` `--line` `--soft` `--primary` `--on` `--bad` `--good`, bar on top: `--bar` `--bar-ink` `--gold`, font: `--font`.

## Theme

Colors, font, gap, corners, borders and shadows come from [theme-ui](https://github.com/SORNISITH/theme-ui). Without it: the default look, light or dark.

```go
themeui.New(themeui.Config{Router: router, Theme: themeui.Nord}).Init() // all UI modules
ecommerceui.Config{CSS: themeui.Dracula.CSS()}   // only this one
```

## API

- `ecommerceui.New(config Config) *Module`
- `(m *Module) Init() error`
- `(m *Module) Mount(router gin.IRouter, host Host) error`: called by `ecommerce`

## Endpoints

| Method | Path | Returns |
| --- | --- | --- |
| `GET` | `/shop` | page |
| `GET` | `/shop/page.js` `/shop/bar.js` `/shop/admin.js` `/shop/page.css` | files of the page |

Links inside: `#/` `#/popular` `#/c/:category` `#/s/:search` `#/p/:product` `#/cart` `#/checkout` `#/checkout/:won` `#/orders` `#/o/:order` `#/admin` `#/admin/sales` `#/admin/coupons`.

`#/checkout/ID` buys one item at its own price, for example a won auction: your app answers `POST {API}/won/ID/orders` like `POST {API}/orders`.
