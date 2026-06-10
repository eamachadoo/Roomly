package household

import (
	"log"
	"strings"

	"golang.org/x/crypto/bcrypt"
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

	err = db.AutoMigrate(&User{}, &Household{})
	if err != nil {
		log.Fatalf("Failed to auto-migrate database: %v", err)
	}

	repo := &Repository{db: db}
	if err := repo.migrateLegacyPhones(); err != nil {
		log.Fatalf("Failed to migrate legacy phone numbers: %v", err)
	}
	if err := repo.enforcePhoneNotNullIfSafe(); err != nil {
		log.Fatalf("Failed to update phone column constraints: %v", err)
	}

	return repo
}

func NewRepositoryWithDB(db *gorm.DB) *Repository {
	return &Repository{db: db}
}

func (r *Repository) CreateUser(email, password, phone string) (*User, error) {
	normalizedPhone, err := NormalizePhone(phone)
	if err != nil {
		return nil, err
	}

	hashedPassword, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		return nil, err
	}

	user := &User{
		Email:    strings.ToLower(strings.TrimSpace(email)),
		Password: string(hashedPassword),
		Phone:    normalizedPhone,
	}

	if err := r.db.Create(user).Error; err != nil {
		return nil, err
	}
	return user, nil
}

func (r *Repository) GetUserByEmail(email string) (*User, error) {
	var user User
	if err := r.db.Where("email = ?", email).First(&user).Error; err != nil {
		return nil, err
	}
	return &user, nil
}

func (r *Repository) GetUserByID(id uint) (*User, error) {
	var user User
	if err := r.db.First(&user, id).Error; err != nil {
		return nil, err
	}
	return &user, nil
}

func (r *Repository) GetUserByIdentifier(identifier string) (*User, error) {
	users, err := r.GetUsersByIdentifier(identifier)
	if err != nil {
		return nil, err
	}
	if len(users) == 0 {
		return nil, gorm.ErrRecordNotFound
	}
	return &users[0], nil
}

func (r *Repository) GetUsersByIdentifier(identifier string) ([]User, error) {
	identifier = strings.TrimSpace(identifier)
	var users []User

	if strings.Contains(identifier, "@") {
		err := r.db.
			Where("email = ?", strings.ToLower(identifier)).
			Order("id ASC").
			Find(&users).Error
		return users, err
	}

	candidates, err := PhoneLookupCandidates(identifier)
	if err != nil {
		return nil, err
	}
	err = r.db.
		Where("phone IN ?", candidates).
		Order("id ASC").
		Find(&users).Error
	return users, err
}

func (r *Repository) UpdateUser(user *User) error {
	normalizedPhone, err := NormalizePhone(user.Phone)
	if err != nil {
		return err
	}
	user.Email = strings.ToLower(strings.TrimSpace(user.Email))
	user.Phone = normalizedPhone
	return r.db.Save(user).Error
}

func (r *Repository) PhoneBelongsToAnotherUser(phone string, userID uint) (bool, error) {
	candidates, err := PhoneLookupCandidates(phone)
	if err != nil {
		return false, err
	}

	var count int64
	err = r.db.Model(&User{}).
		Where("id <> ? AND phone IN ?", userID, candidates).
		Count(&count).Error
	return count > 0, err
}

func (r *Repository) migrateLegacyPhones() error {
	var users []User
	if err := r.db.Select("id", "phone").Where("phone IS NOT NULL AND phone <> ''").Find(&users).Error; err != nil {
		return err
	}

	return r.db.Transaction(func(tx *gorm.DB) error {
		for _, user := range users {
			normalized, err := NormalizePhone(user.Phone)
			if err != nil || normalized == user.Phone {
				continue
			}
			if err := tx.Model(&User{}).
				Where("id = ?", user.ID).
				UpdateColumn("phone", normalized).Error; err != nil {
				return err
			}
		}
		return nil
	})
}

func (r *Repository) enforcePhoneNotNullIfSafe() error {
	var blankCount int64
	if err := r.db.Model(&User{}).
		Where("phone IS NULL OR phone = ''").
		Count(&blankCount).Error; err != nil {
		return err
	}
	if blankCount > 0 {
		return nil
	}
	return r.db.Exec(`ALTER TABLE "users" ALTER COLUMN "phone" SET NOT NULL`).Error
}

func (r *Repository) CreateHousehold(name, houseType string, ownerID uint, groceries, chores, debts bool) (*Household, error) {
	household := &Household{
		Name:            name,
		Type:            houseType,
		ManageGroceries: groceries,
		ManageChores:    chores,
		ManageDebts:     debts,
		OwnerUserID:     ownerID,
	}

	err := r.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Create(household).Error; err != nil {
			return err
		}

		var owner User
		if err := tx.First(&owner, ownerID).Error; err != nil {
			return err
		}

		if err := tx.Model(household).Association("Users").Append(&owner); err != nil {
			return err
		}

		return nil
	})

	if err != nil {
		return nil, err
	}

	return household, nil
}

func (r *Repository) GetHousehold(id uint) (*Household, error) {
	var household Household
	if err := r.db.Preload("Users").First(&household, id).Error; err != nil {
		return nil, err
	}
	return &household, nil
}

func (r *Repository) UpdateHousehold(household *Household) error {
	return r.db.Save(household).Error
}

func (r *Repository) AddUserToHousehold(householdID uint, user *User) error {
	var household Household
	if err := r.db.First(&household, householdID).Error; err != nil {
		return err
	}

	return r.db.Model(&household).Association("Users").Append(user)
}

func (r *Repository) GetUserHouseholds(userID uint) ([]*Household, error) {
	var user User
	if err := r.db.Preload("Households.Users").First(&user, userID).Error; err != nil {
		return nil, err
	}
	result := make([]*Household, len(user.Households))
	for i := range user.Households {
		result[i] = &user.Households[i]
	}
	return result, nil
}

func (r *Repository) DeleteUser(id uint) error {
	user := &User{}
	if err := r.db.First(user, id).Error; err != nil {
		return err
	}
	if err := r.db.Model(user).Association("Households").Clear(); err != nil {
		return err
	}
	return r.db.Unscoped().Delete(user).Error
}

func (r *Repository) IsUserInHousehold(householdID uint, userID uint) (bool, error) {
	var count int64
	err := r.db.Table("household_users").Where("household_id = ? AND user_id = ?", householdID, userID).Count(&count).Error
	if err != nil {
		return false, err
	}
	return count > 0, nil
}

// RemoveUserFromHousehold deletes the (household_id, user_id) row from the
// many-to-many join table. No-op if the row does not exist.
func (r *Repository) RemoveUserFromHousehold(householdID uint, userID uint) error {
	return r.db.Exec(`DELETE FROM "household_users" WHERE household_id = ? AND user_id = ?`, householdID, userID).Error
}
