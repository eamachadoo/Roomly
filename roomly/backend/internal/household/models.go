package household

import (
	"time"

	"gorm.io/gorm"
)

type User struct {
	ID         uint           `gorm:"primaryKey" json:"id"`
	Email      string         `gorm:"uniqueIndex;not null" json:"email"`
	Password   string         `gorm:"not null" json:"-"`
	Name       string         `gorm:"not null" json:"name"`
	Phone      string         `gorm:"not null;index" json:"phone"`
	Households []Household    `gorm:"many2many:household_users;" json:"-"`
	CreatedAt  time.Time      `json:"created_at"`
	UpdatedAt  time.Time      `json:"updated_at"`
	DeletedAt  gorm.DeletedAt `gorm:"index" json:"-"`
}

type Household struct {
	ID              uint           `gorm:"primaryKey" json:"id"`
	Name            string         `gorm:"not null" json:"name"`
	Type            string         `gorm:"not null;default:'university'" json:"type"` // "university", "family"
	ManageGroceries bool           `gorm:"default:true" json:"manage_groceries"`
	ManageChores    bool           `gorm:"default:true" json:"manage_chores"`
	ManageDebts     bool           `gorm:"default:true" json:"manage_debts"`
	OwnerUserID     uint           `gorm:"not null" json:"owner_user_id"`
	Users           []User         `gorm:"many2many:household_users;" json:"users,omitempty"`
	CreatedAt       time.Time      `json:"created_at"`
	UpdatedAt       time.Time      `json:"updated_at"`
	DeletedAt       gorm.DeletedAt `gorm:"index" json:"-"`
}
