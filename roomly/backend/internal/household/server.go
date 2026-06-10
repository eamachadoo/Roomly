package household

import (
	"context"
	"crypto/rand"
	"fmt"
	"sync"
	"time"

	"github.com/FEUP-LGP-2026/SC25/roomly/backend/pkg/auth"
	pb "github.com/FEUP-LGP-2026/SC25/roomly/backend/proto/household/v1"
	"golang.org/x/crypto/bcrypt"
)

type inviteEntry struct {
	householdID uint
	expiresAt   time.Time
}

type Server struct {
	pb.UnimplementedHouseholdServiceServer
	repo        *Repository
	inviteMu    sync.Mutex
	inviteCodes map[string]inviteEntry
}

func generateCode() (string, error) {
	const charset = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"
	b := make([]byte, 6)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	for i := range b {
		b[i] = charset[int(b[i])%len(charset)]
	}
	return string(b), nil
}

func NewServer(repo *Repository) *Server {
	return &Server{repo: repo, inviteCodes: make(map[string]inviteEntry)}
}

func convertUser(u *User) *pb.User {
	return &pb.User{
		Id:    int64(u.ID),
		Email: u.Email,
		Name:  u.Name,
		Phone: u.Phone,
	}
}

func convertHousehold(h *Household) *pb.Household {
	var members []*pb.User
	for _, u := range h.Users {
		members = append(members, convertUser(&u))
	}

	return &pb.Household{
		Id:              int64(h.ID),
		Name:            h.Name,
		Type:            h.Type,
		ManageGroceries: h.ManageGroceries,
		ManageChores:    h.ManageChores,
		ManageDebts:     h.ManageDebts,
		Members:         members,
		OwnerUserId:     int64(h.OwnerUserID),
		CreatedAt:       h.CreatedAt.Format(time.RFC3339),
	}
}

func (s *Server) CreateAccount(ctx context.Context, req *pb.CreateAccountRequest) (*pb.CreateAccountResponse, error) {
	normalizedPhone, err := NormalizePhone(req.Phone)
	if err != nil {
		return nil, err
	}

	existingUsers, err := s.repo.GetUsersByIdentifier(normalizedPhone)
	if err != nil {
		return nil, fmt.Errorf("failed to check phone number: %w", err)
	}
	if len(existingUsers) > 0 {
		return nil, fmt.Errorf("phone number already exists")
	}

	user, err := s.repo.CreateUser(req.Email, req.Password, normalizedPhone)
	if err != nil {
		return nil, fmt.Errorf("failed to create user: %w", err)
	}

	return &pb.CreateAccountResponse{
		User: convertUser(user),
	}, nil
}

func (s *Server) Login(ctx context.Context, req *pb.LoginRequest) (*pb.LoginResponse, error) {
	users, err := s.repo.GetUsersByIdentifier(req.Email)
	if err != nil || len(users) == 0 {
		return nil, fmt.Errorf("invalid email/phone or password")
	}

	var user *User
	for i := range users {
		if bcrypt.CompareHashAndPassword([]byte(users[i].Password), []byte(req.Password)) == nil {
			user = &users[i]
			break
		}
	}
	if user == nil {
		return nil, fmt.Errorf("invalid email/phone or password")
	}

	token, err := auth.GenerateJWT(user.ID, user.Email)
	if err != nil {
		return nil, fmt.Errorf("failed to generate token")
	}

	return &pb.LoginResponse{
		Token: token,
		User:  convertUser(user),
	}, nil
}

func (s *Server) CustomizeAccount(ctx context.Context, req *pb.CustomizeAccountRequest) (*pb.CustomizeAccountResponse, error) {
	user, err := s.repo.GetUserByID(uint(req.UserId))
	if err != nil {
		return nil, fmt.Errorf("user not found")
	}

	normalizedPhone, err := NormalizePhone(req.Phone)
	if err != nil {
		return nil, err
	}
	currentPhone, currentErr := NormalizePhone(user.Phone)
	if currentErr != nil || normalizedPhone != currentPhone {
		conflict, err := s.repo.PhoneBelongsToAnotherUser(normalizedPhone, user.ID)
		if err != nil {
			return nil, fmt.Errorf("failed to check phone number: %w", err)
		}
		if conflict {
			return nil, fmt.Errorf("phone number already exists")
		}
	}

	user.Name = req.Name
	user.Phone = normalizedPhone

	if err := s.repo.UpdateUser(user); err != nil {
		return nil, fmt.Errorf("failed to update user")
	}

	return &pb.CustomizeAccountResponse{
		User: convertUser(user),
	}, nil
}

func (s *Server) GetUser(ctx context.Context, req *pb.GetUserRequest) (*pb.GetUserResponse, error) {
	user, err := s.repo.GetUserByID(uint(req.UserId))
	if err != nil {
		return nil, fmt.Errorf("user not found")
	}
	return &pb.GetUserResponse{User: convertUser(user)}, nil
}

func (s *Server) CreateHousehold(ctx context.Context, req *pb.CreateHouseholdRequest) (*pb.CreateHouseholdResponse, error) {
	h, err := s.repo.CreateHousehold(
		req.Name, req.Type, uint(req.OwnerUserId),
		req.ManageGroceries, req.ManageChores, req.ManageDebts,
	)
	if err != nil {
		return nil, fmt.Errorf("failed to create household: %w", err)
	}

	return &pb.CreateHouseholdResponse{
		Household: convertHousehold(h),
	}, nil
}

func (s *Server) InviteUser(ctx context.Context, req *pb.InviteUserRequest) (*pb.InviteUserResponse, error) {
	userToInvite, err := s.repo.GetUserByEmail(req.EmailToInvite)
	if err != nil {
		return nil, fmt.Errorf("user with email %s not found", req.EmailToInvite)
	}

	err = s.repo.AddUserToHousehold(uint(req.HouseholdId), userToInvite)
	if err != nil {
		return nil, fmt.Errorf("failed to invite user: %w", err)
	}

	return &pb.InviteUserResponse{
		Success:       true,
		Message:       "User added successfully",
		InvitedUserId: int64(userToInvite.ID),
	}, nil
}

func (s *Server) UpdateHouseholdConfig(ctx context.Context, req *pb.UpdateHouseholdConfigRequest) (*pb.UpdateHouseholdConfigResponse, error) {
	h, err := s.repo.GetHousehold(uint(req.HouseholdId))
	if err != nil {
		return nil, fmt.Errorf("household not found")
	}

	if req.Name != "" {
		h.Name = req.Name
	}
	h.Type = req.Type
	h.ManageGroceries = req.ManageGroceries
	h.ManageChores = req.ManageChores
	h.ManageDebts = req.ManageDebts

	if err := s.repo.UpdateHousehold(h); err != nil {
		return nil, fmt.Errorf("failed to update household config: %w", err)
	}

	return &pb.UpdateHouseholdConfigResponse{
		Household: convertHousehold(h),
	}, nil
}

func (s *Server) CheckMembership(ctx context.Context, req *pb.CheckMembershipRequest) (*pb.CheckMembershipResponse, error) {
	isMember, err := s.repo.IsUserInHousehold(uint(req.HouseholdId), uint(req.UserId))
	if err != nil {
		return nil, fmt.Errorf("failed to check membership: %w", err)
	}

	return &pb.CheckMembershipResponse{
		IsMember: isMember,
	}, nil
}

func (s *Server) GetHousehold(ctx context.Context, req *pb.GetHouseholdRequest) (*pb.GetHouseholdResponse, error) {
	h, err := s.repo.GetHousehold(uint(req.HouseholdId))
	if err != nil {
		return nil, fmt.Errorf("household not found")
	}

	return &pb.GetHouseholdResponse{
		Household: convertHousehold(h),
	}, nil
}

func (s *Server) GetUserHouseholds(ctx context.Context, req *pb.GetUserHouseholdsRequest) (*pb.GetUserHouseholdsResponse, error) {
	households, err := s.repo.GetUserHouseholds(uint(req.UserId))
	if err != nil {
		return nil, fmt.Errorf("failed to fetch households: %w", err)
	}

	var pbHouseholds []*pb.Household
	for _, h := range households {
		pbHouseholds = append(pbHouseholds, convertHousehold(h))
	}

	return &pb.GetUserHouseholdsResponse{Households: pbHouseholds}, nil
}

func (s *Server) GenerateInviteCode(ctx context.Context, req *pb.GenerateInviteCodeRequest) (*pb.GenerateInviteCodeResponse, error) {
	code, err := generateCode()
	if err != nil {
		return nil, fmt.Errorf("failed to generate code")
	}

	expiresAt := time.Now().Add(5 * time.Minute)

	s.inviteMu.Lock()
	// Clean up expired codes lazily
	for k, v := range s.inviteCodes {
		if time.Now().After(v.expiresAt) {
			delete(s.inviteCodes, k)
		}
	}
	s.inviteCodes[code] = inviteEntry{householdID: uint(req.HouseholdId), expiresAt: expiresAt}
	s.inviteMu.Unlock()

	return &pb.GenerateInviteCodeResponse{
		Code:      code,
		ExpiresAt: expiresAt.Unix(),
	}, nil
}

func (s *Server) DeleteAccount(ctx context.Context, req *pb.DeleteAccountRequest) (*pb.DeleteAccountResponse, error) {
	if err := s.repo.DeleteUser(uint(req.UserId)); err != nil {
		return nil, fmt.Errorf("failed to delete account: %w", err)
	}
	return &pb.DeleteAccountResponse{Success: true}, nil
}

// LeaveHousehold removes the user from the household. The owner cannot leave
// their own household — they must transfer ownership or delete the household
// first (out of scope for the MVP).
func (s *Server) LeaveHousehold(ctx context.Context, req *pb.LeaveHouseholdRequest) (*pb.LeaveHouseholdResponse, error) {
	h, err := s.repo.GetHousehold(uint(req.HouseholdId))
	if err != nil {
		return nil, fmt.Errorf("household not found: %w", err)
	}
	if h.OwnerUserID == uint(req.UserId) {
		return nil, fmt.Errorf("owner cannot leave the household")
	}
	if err := s.repo.RemoveUserFromHousehold(uint(req.HouseholdId), uint(req.UserId)); err != nil {
		return nil, fmt.Errorf("failed to remove user from household: %w", err)
	}
	return &pb.LeaveHouseholdResponse{Success: true}, nil
}

// RemoveMember lets the owner remove another member from the household. The
// owner cannot remove themselves through this path.
func (s *Server) RemoveMember(ctx context.Context, req *pb.RemoveMemberRequest) (*pb.RemoveMemberResponse, error) {
	h, err := s.repo.GetHousehold(uint(req.HouseholdId))
	if err != nil {
		return nil, fmt.Errorf("household not found: %w", err)
	}
	if h.OwnerUserID != uint(req.OwnerUserId) {
		return nil, fmt.Errorf("only the household owner can remove members")
	}
	if req.OwnerUserId == req.TargetUserId {
		return nil, fmt.Errorf("owner cannot remove themselves")
	}
	if err := s.repo.RemoveUserFromHousehold(uint(req.HouseholdId), uint(req.TargetUserId)); err != nil {
		return nil, fmt.Errorf("failed to remove member: %w", err)
	}
	return &pb.RemoveMemberResponse{Success: true}, nil
}

func (s *Server) JoinHouseholdByCode(ctx context.Context, req *pb.JoinHouseholdByCodeRequest) (*pb.JoinHouseholdByCodeResponse, error) {
	s.inviteMu.Lock()
	entry, ok := s.inviteCodes[req.Code]
	if ok && time.Now().After(entry.expiresAt) {
		delete(s.inviteCodes, req.Code)
		ok = false
	}
	if ok {
		delete(s.inviteCodes, req.Code)
	}
	s.inviteMu.Unlock()

	if !ok {
		return nil, fmt.Errorf("invalid or expired invite code")
	}

	user, err := s.repo.GetUserByID(uint(req.UserId))
	if err != nil {
		return nil, fmt.Errorf("user not found")
	}

	alreadyMember, _ := s.repo.IsUserInHousehold(entry.householdID, uint(req.UserId))
	if !alreadyMember {
		if err := s.repo.AddUserToHousehold(entry.householdID, user); err != nil {
			return nil, fmt.Errorf("failed to join household: %w", err)
		}
	}

	h, err := s.repo.GetHousehold(entry.householdID)
	if err != nil {
		return nil, fmt.Errorf("household not found")
	}

	return &pb.JoinHouseholdByCodeResponse{
		Household: convertHousehold(h),
	}, nil
}
