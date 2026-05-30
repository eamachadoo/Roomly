package notification

import (
	"log"
	"time"

	"gorm.io/driver/postgres"
	"gorm.io/gorm"
)

type Repository struct {
	db *gorm.DB
}

func NewRepository(dsn string) *Repository {
	db, err := gorm.Open(postgres.Open(dsn), &gorm.Config{})
	if err != nil {
		log.Fatalf("Failed to connect to database: %v", err)
	}

	if err := db.AutoMigrate(&Notification{}); err != nil {
		log.Fatalf("Failed to auto-migrate notifications: %v", err)
	}

	return &Repository{db: db}
}

func (r *Repository) Create(userID uint, notifType, priority, title, body string) (*Notification, error) {
	return r.CreateWithEntity(userID, notifType, priority, 0, title, body)
}

func (r *Repository) CreateWithEntity(userID uint, notifType, priority string, entityID int64, title, body string) (*Notification, error) {
	if priority == "" {
		priority = "normal"
	}
	n := &Notification{
		UserID:   userID,
		Type:     notifType,
		Priority: priority,
		EntityID: entityID,
		Title:    title,
		Body:     body,
	}
	if err := r.db.Create(n).Error; err != nil {
		return nil, err
	}
	return n, nil
}

func (r *Repository) GetByTypeAndEntity(userID uint, notifType string, entityID int64, since time.Time) ([]Notification, error) {
	var notifications []Notification
	if err := r.db.Where("user_id = ? AND type = ? AND entity_id = ? AND created_at >= ?",
		userID, notifType, entityID, since,
	).Order("created_at desc").Find(&notifications).Error; err != nil {
		return nil, err
	}
	return notifications, nil
}

func (r *Repository) GetByUser(userID uint, unreadOnly bool) ([]Notification, error) {
	var notifications []Notification
	q := r.db.Where("user_id = ?", userID)
	if unreadOnly {
		q = q.Where("read = false")
	}
	if err := q.Order("created_at desc").Find(&notifications).Error; err != nil {
		return nil, err
	}
	return notifications, nil
}

func (r *Repository) MarkAsRead(notificationID, userID uint) error {
	return r.db.Model(&Notification{}).
		Where("id = ? AND user_id = ?", notificationID, userID).
		Update("read", true).Error
}

func (r *Repository) MarkAllAsRead(userID uint) error {
	return r.db.Model(&Notification{}).
		Where("user_id = ? AND read = false", userID).
		Update("read", true).Error
}

func (r *Repository) Delete(ids []uint, userID uint) error {
	return r.db.Where("id IN ? AND user_id = ?", ids, userID).Delete(&Notification{}).Error
}
