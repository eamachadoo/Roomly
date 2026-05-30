package notification

import (
	"time"

	"gorm.io/gorm"
)

// Priority values: "low", "normal", "high", "critical"
type Notification struct {
	ID        uint           `gorm:"primaryKey" json:"id"`
	UserID    uint           `gorm:"not null;index" json:"user_id"`
	Type      string         `gorm:"not null;index" json:"type"`
	EntityID  int64          `gorm:"index" json:"entity_id"` // 0 = not linked to a specific entity
	Title     string         `gorm:"not null" json:"title"`
	Body      string         `json:"body"`
	Priority  string         `gorm:"not null;default:normal;index" json:"priority"`
	Read      bool           `gorm:"default:false" json:"read"`
	CreatedAt time.Time      `json:"created_at"`
	UpdatedAt time.Time      `json:"updated_at"`
	DeletedAt gorm.DeletedAt `gorm:"index" json:"-"`
}
