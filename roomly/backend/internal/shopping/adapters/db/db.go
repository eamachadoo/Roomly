package db

import (
	"github.com/FEUP-LGP-2026/SC25/roomly/backend/internal/shopping/application/core/domain"
	"gorm.io/gorm"
)

type Adapter struct {
	db *gorm.DB
}

type ShoppingItem struct {
	gorm.Model
	HouseholdID     int64
	Name            string
	Quantity        string
	AddedByUserID   int64
	IsPersonal      bool
	ClaimedByUserID int64
	Completed       bool
}

func NewAdapter(db *gorm.DB) (*Adapter, error) {
	if err := db.AutoMigrate(&ShoppingItem{}); err != nil {
		return nil, err
	}
	return &Adapter{db: db}, nil
}

func (a *Adapter) GetShoppingItems(householdID int64) ([]domain.ShoppingItem, error) {
	var items []ShoppingItem
	if err := a.db.Where("household_id = ?", householdID).
		Order("completed ASC, created_at DESC").
		Find(&items).Error; err != nil {
		return nil, err
	}
	res := make([]domain.ShoppingItem, len(items))
	for i, it := range items {
		res[i] = toDomain(it)
	}
	return res, nil
}

func (a *Adapter) AddShoppingItem(item *domain.ShoppingItem) (*domain.ShoppingItem, error) {
	dbItem := &ShoppingItem{
		HouseholdID:   item.HouseholdID,
		Name:          item.Name,
		Quantity:      item.Quantity,
		AddedByUserID: item.AddedByUserID,
		IsPersonal:    item.IsPersonal,
		Completed:     false,
	}
	if err := a.db.Create(dbItem).Error; err != nil {
		return nil, err
	}
	d := toDomain(*dbItem)
	return &d, nil
}

func (a *Adapter) CompleteShoppingItem(itemID int64) error {
	return a.db.Model(&ShoppingItem{}).Where("id = ?", itemID).Update("completed", true).Error
}

func (a *Adapter) UncompleteShoppingItem(itemID int64) error {
	return a.db.Model(&ShoppingItem{}).Where("id = ?", itemID).Update("completed", false).Error
}

func (a *Adapter) DeleteShoppingItem(itemID int64) error {
	return a.db.Delete(&ShoppingItem{}, itemID).Error
}

func toDomain(it ShoppingItem) domain.ShoppingItem {
	return domain.ShoppingItem{
		ID:              int64(it.ID),
		HouseholdID:     it.HouseholdID,
		Name:            it.Name,
		Quantity:        it.Quantity,
		AddedByUserID:   it.AddedByUserID,
		IsPersonal:      it.IsPersonal,
		ClaimedByUserID: it.ClaimedByUserID,
		Completed:       it.Completed,
		CreatedAt:       it.CreatedAt,
	}
}
