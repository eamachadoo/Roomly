package api

import (
	"errors"
	"time"

	"github.com/FEUP-LGP-2026/SC25/roomly/backend/internal/shopping/application/core/domain"
	"github.com/FEUP-LGP-2026/SC25/roomly/backend/internal/shopping/ports"
)

type Application struct {
	db ports.DBPort
}

func NewApplication(db ports.DBPort) *Application {
	return &Application{db: db}
}

func (a *Application) GetShoppingItems(householdID int64) ([]domain.ShoppingItem, error) {
	return a.db.GetShoppingItems(householdID)
}

func (a *Application) AddShoppingItem(item *domain.ShoppingItem) (*domain.ShoppingItem, error) {
	if item.Name == "" {
		return nil, errors.New("item name cannot be empty")
	}
	item.CreatedAt = time.Now()
	return a.db.AddShoppingItem(item)
}

func (a *Application) CompleteShoppingItem(itemID int64) error {
	return a.db.CompleteShoppingItem(itemID)
}

func (a *Application) UncompleteShoppingItem(itemID int64) error {
	return a.db.UncompleteShoppingItem(itemID)
}

func (a *Application) DeleteShoppingItem(itemID int64) error {
	return a.db.DeleteShoppingItem(itemID)
}
