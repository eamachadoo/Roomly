package household

import (
	"context"
	"fmt"
	"log"

	"github.com/roomly/backend/pkg/auth"
	pb "github.com/roomly/backend/proto/household/v1"
	"golang.org/x/crypto/bcrypt"
)

type Server struct {
	pb.UnimplementedHouseholdServiceServer
	repo *Repository
}

func NewServer(repo *Repository) *Server {
	return &Server{repo: repo}
}

func convertUser(u *User) *pb.User {
	return &pb.User{
		Id:        int64(u.ID),
		Email:     u.Email,
		Name:      u.Name,
		Phone:     u.Phone,
		IconColor: u.IconColor,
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
	}
}

func (s *Server) CreateAccount(ctx context.Context, req *pb.CreateAccountRequest) (*pb.CreateAccountResponse, error) {
	log.Printf("[MOCK NOTIFICATION] Creating account for email: %s", req.Email)
	user, err := s.repo.CreateUser(req.Email, req.Password, req.Name)
	if err != nil {
		return nil, fmt.Errorf("failed to create user: %w", err)
	}

	return &pb.CreateAccountResponse{
		User: convertUser(user),
	}, nil
}

func (s *Server) Login(ctx context.Context, req *pb.LoginRequest) (*pb.LoginResponse, error) {
	user, err := s.repo.GetUserByEmail(req.Email)
	if err != nil {
		return nil, fmt.Errorf("invalid email or password")
	}

	err = bcrypt.CompareHashAndPassword([]byte(user.Password), []byte(req.Password))
	if err != nil {
		return nil, fmt.Errorf("invalid email or password")
	}

	token, err := auth.GenerateJWT(user.ID, user.Email)
	if err != nil {
		return nil, fmt.Errorf("failed to generate token")
	}

	log.Printf("[MOCK NOTIFICATION] User %s logged in successfully", user.Email)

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

	user.Name = req.Name
	user.Phone = req.Phone
	user.IconColor = req.IconColor

	if err := s.repo.UpdateUser(user); err != nil {
		return nil, fmt.Errorf("failed to update user")
	}

	return &pb.CustomizeAccountResponse{
		User: convertUser(user),
	}, nil
}

func (s *Server) CreateHousehold(ctx context.Context, req *pb.CreateHouseholdRequest) (*pb.CreateHouseholdResponse, error) {
	h, err := s.repo.CreateHousehold(
		req.Name, req.Type, uint(req.OwnerUserId),
		req.ManageGroceries, req.ManageChores, req.ManageDebts,
	)
	if err != nil {
		return nil, fmt.Errorf("failed to create household: %w", err)
	}

	log.Printf("[MOCK NOTIFICATION] Household %s created by user %d", h.Name, h.OwnerUserID)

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

	log.Printf("[MOCK NOTIFICATION] ALERT: User %s has been added to household %d", req.EmailToInvite, req.HouseholdId)

	return &pb.InviteUserResponse{
		Success: true,
		Message: "User added successfully",
	}, nil
}

func (s *Server) UpdateHouseholdConfig(ctx context.Context, req *pb.UpdateHouseholdConfigRequest) (*pb.UpdateHouseholdConfigResponse, error) {
	h, err := s.repo.GetHousehold(uint(req.HouseholdId))
	if err != nil {
		return nil, fmt.Errorf("household not found")
	}

	h.Type = req.Type
	h.ManageGroceries = req.ManageGroceries
	h.ManageChores = req.ManageChores
	h.ManageDebts = req.ManageDebts

	if err := s.repo.UpdateHousehold(h); err != nil {
		return nil, fmt.Errorf("failed to update household config: %w", err)
	}

	log.Printf("[MOCK NOTIFICATION] Household config updated for household %d", h.ID)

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
