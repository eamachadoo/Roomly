package ports

import "github.com/FEUP-LGP-2026/SC25/roomly/backend/internal/shopping/application/core/domain"

type APIPort interface {
	GetShoppingItems(householdID int64) ([]domain.ShoppingItem, error)
	AddShoppingItem(item *domain.ShoppingItem) (*domain.ShoppingItem, error)
	CompleteShoppingItem(itemID int64) error
	UncompleteShoppingItem(itemID int64) error
	DeleteShoppingItem(itemID int64) error
}
