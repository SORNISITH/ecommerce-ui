// Demo of ecommerce-ui: go run ./example, then open http://127.0.0.1:8143
package main

import (
	_ "embed"
	"encoding/json"
	"html/template"
	"net/http"
	"slices"
	"strings"
	"sync"

	ecommerceui "github.com/SORNISITH/ecommerce-ui"
	themeui "github.com/SORNISITH/theme-ui"
	"github.com/gin-gonic/gin"
)

//go:embed index.html
var pageText string

var page = template.Must(template.New("page").Parse(pageText))

type fakeVariant struct {
	ID         string `json:"id"`
	Name       string `json:"name"`
	SKU        string `json:"sku"`
	PriceCents int64  `json:"price_cents"`
	WasCents   int64  `json:"was_cents"`
	Stock      int64  `json:"stock"`
	Condition  string `json:"condition"`
}

type fakeProduct struct {
	ID          string         `json:"id"`
	CategoryID  string         `json:"category_id"`
	Slug        string         `json:"slug"`
	Name        string         `json:"name"`
	Brand       string         `json:"brand"`
	Description string         `json:"description"`
	Images      []string       `json:"images"`
	PriceCents  int64          `json:"price_cents"`
	WasCents    int64          `json:"was_cents"`
	Stock       int64          `json:"stock"`
	Data        map[string]any `json:"data"`
	Variants    []fakeVariant  `json:"variants"`
}

type fakeCartItem struct {
	VariantID   string `json:"variant_id"`
	ProductID   string `json:"product_id"`
	ProductName string `json:"product_name"`
	VariantName string `json:"variant_name"`
	PriceCents  int64  `json:"price_cents"`
	Quantity    int64  `json:"quantity"`
}

type fakeOrder struct {
	ID         string         `json:"id"`
	Status     string         `json:"status"`
	Items      []fakeCartItem `json:"items"`
	TotalCents int64          `json:"total_cents"`
	CreatedAt  int64          `json:"created_at"`
}

type fakeShop struct {
	mu       sync.Mutex
	cats     []map[string]any
	products []fakeProduct
	cart     map[string]int64
	orders   []fakeOrder
}

func newFakeShop() *fakeShop {
	return &fakeShop{
		cats: []map[string]any{
			{"id": "c1", "parent_id": "", "slug": "drinks", "name": "Drinks"},
			{"id": "c2", "parent_id": "", "slug": "crafts", "name": "Crafts"},
		},
		products: []fakeProduct{
			{
				ID: "p1", CategoryID: "c1", Slug: "kampot-tea", Name: "Kampot Green Tea", Brand: "Sok",
				Description: "Fresh tea leaves packed in a tin box.", Images: []string{}, PriceCents: 650, WasCents: 800, Stock: 12,
				Data:     map[string]any{"Origin": "Kampot"},
				Variants: []fakeVariant{{ID: "v1", Name: "100g Tin", SKU: "TEA-100", PriceCents: 650, WasCents: 800, Stock: 12, Condition: "new"}},
			},
			{
				ID: "p2", CategoryID: "c2", Slug: "krama-scarf", Name: "Cotton Krama", Brand: "Sok",
				Description: "Hand-woven cotton scarf.", Images: []string{}, PriceCents: 1200, Stock: 7,
				Data: map[string]any{"Material": "Cotton"},
				Variants: []fakeVariant{
					{ID: "v2", Name: "Blue", SKU: "KRM-B", PriceCents: 1200, Stock: 4, Condition: "new"},
					{ID: "v3", Name: "Red", SKU: "KRM-R", PriceCents: 1200, Stock: 3, Condition: "new"},
				},
			},
		},
		cart: map[string]int64{"v1": 1},
		orders: []fakeOrder{
			{ID: "ord-1", Status: "pending", Items: []fakeCartItem{{VariantID: "v2", ProductID: "p2", ProductName: "Cotton Krama", VariantName: "Blue", PriceCents: 1200, Quantity: 1}}, TotalCents: 1200, CreatedAt: 1700000000000},
		},
	}
}

func (s *fakeShop) cartPayload() gin.H {
	items := []fakeCartItem{}
	var qty, total int64
	for vid, q := range s.cart {
		if q <= 0 {
			continue
		}
		for _, p := range s.products {
			for _, v := range p.Variants {
				if v.ID == vid {
					items = append(items, fakeCartItem{VariantID: v.ID, ProductID: p.ID, ProductName: p.Name, VariantName: v.Name, PriceCents: v.PriceCents, Quantity: q})
					qty += q
					total += v.PriceCents * q
				}
			}
		}
	}
	return gin.H{"items": items, "quantity": qty, "total_cents": total, "guest": false}
}

func main() {
	r := gin.New()
	if err := themeui.New(themeui.Config{Router: r, Pick: func(c *gin.Context) themeui.Theme {
		name, _ := c.Cookie("theme")
		theme, _ := themeui.Find(name)
		return theme
	}}).Init(); err != nil {
		panic(err)
	}
	r.GET("/", func(c *gin.Context) {
		if name, set := c.GetQuery("theme"); set {
			if theme, ok := themeui.Find(name); ok {
				c.SetCookie("theme", theme.Name, 0, "/", "", false, true)
			} else {
				c.SetCookie("theme", "", -1, "/", "", false, true)
			}
			c.Redirect(http.StatusSeeOther, "/")
			return
		}
		name, _ := c.Cookie("theme")
		theme, _ := themeui.Find(name)
		c.Header("Content-Type", "text/html; charset=utf-8")
		_ = page.Execute(c.Writer, gin.H{"Themes": themeui.Themes, "Theme": theme})
	})

	shop := newFakeShop()
	api := r.Group("/api/shop")
	api.GET("/categories", func(c *gin.Context) { c.JSON(http.StatusOK, shop.cats) })
	api.GET("/products", func(c *gin.Context) {
		q := strings.ToLower(c.Query("q"))
		cat := c.Query("category")
		shop.mu.Lock()
		defer shop.mu.Unlock()
		out := []fakeProduct{}
		for _, p := range shop.products {
			if q != "" && !strings.Contains(strings.ToLower(p.Name), q) {
				continue
			}
			if cat != "" {
				ok := false
				for _, ct := range shop.cats {
					if ct["slug"] == cat && ct["id"] == p.CategoryID {
						ok = true
					}
				}
				if !ok {
					continue
				}
			}
			out = append(out, p)
		}
		c.JSON(http.StatusOK, gin.H{"items": out, "next": ""})
	})
	api.GET("/products/:slug", func(c *gin.Context) {
		slug := c.Param("slug")
		shop.mu.Lock()
		defer shop.mu.Unlock()
		for _, p := range shop.products {
			if p.Slug == slug || p.ID == slug {
				c.JSON(http.StatusOK, p)
				return
			}
		}
		c.Status(http.StatusNotFound)
	})
	api.GET("/cart", func(c *gin.Context) {
		shop.mu.Lock()
		defer shop.mu.Unlock()
		c.JSON(http.StatusOK, shop.cartPayload())
	})
	api.POST("/cart", func(c *gin.Context) {
		var in struct {
			VariantID string `json:"variant_id"`
			Quantity  int64  `json:"quantity"`
		}
		if err := json.NewDecoder(c.Request.Body).Decode(&in); err != nil {
			c.Status(http.StatusBadRequest)
			return
		}
		shop.mu.Lock()
		defer shop.mu.Unlock()
		if in.Quantity < 1 {
			in.Quantity = 1
		}
		shop.cart[in.VariantID] += in.Quantity
		c.JSON(http.StatusOK, shop.cartPayload())
	})
	api.PUT("/cart/:id", func(c *gin.Context) {
		var in struct {
			Quantity int64 `json:"quantity"`
		}
		if err := json.NewDecoder(c.Request.Body).Decode(&in); err != nil {
			c.Status(http.StatusBadRequest)
			return
		}
		shop.mu.Lock()
		defer shop.mu.Unlock()
		if in.Quantity <= 0 {
			delete(shop.cart, c.Param("id"))
		} else {
			shop.cart[c.Param("id")] = in.Quantity
		}
		c.JSON(http.StatusOK, shop.cartPayload())
	})
	api.GET("/orders", func(c *gin.Context) {
		shop.mu.Lock()
		defer shop.mu.Unlock()
		c.JSON(http.StatusOK, gin.H{"items": slices.Clone(shop.orders), "next": ""})
	})
	api.GET("/orders/:id", func(c *gin.Context) {
		shop.mu.Lock()
		defer shop.mu.Unlock()
		for _, o := range shop.orders {
			if o.ID == c.Param("id") {
				c.JSON(http.StatusOK, o)
				return
			}
		}
		c.Status(http.StatusNotFound)
	})
	api.POST("/orders", func(c *gin.Context) {
		shop.mu.Lock()
		defer shop.mu.Unlock()
		payload := shop.cartPayload()
		items := payload["items"].([]fakeCartItem)
		total := payload["total_cents"].(int64)
		o := fakeOrder{ID: "ord-" + string(rune('2'+len(shop.orders))), Status: "pending", Items: items, TotalCents: total, CreatedAt: 1700000100000}
		if c.Query("preview") == "1" {
			c.JSON(http.StatusOK, o)
			return
		}
		shop.orders = append([]fakeOrder{o}, shop.orders...)
		shop.cart = map[string]int64{}
		c.JSON(http.StatusCreated, o)
	})
	api.GET("/admin/orders", func(c *gin.Context) {
		shop.mu.Lock()
		defer shop.mu.Unlock()
		c.JSON(http.StatusOK, gin.H{"items": slices.Clone(shop.orders), "next": ""})
	})

	if err := ecommerceui.New(ecommerceui.Config{Router: r, Prefix: "/shop", API: "/api/shop", Title: "Sok Shop", HomeURL: "/"}).Init(); err != nil {
		panic(err)
	}
	if err := r.Run("127.0.0.1:8143"); err != nil {
		panic(err)
	}
}
