package auth

import "testing"

func TestArgon2AndJWT(t *testing.T) {
	svc := NewService("test-secret")
	u, tok, err := svc.Authenticate("engineer", "engineer123!")
	if err != nil {
		t.Fatalf("expected valid login, got %v", err)
	}
	if u.Role != RoleEngineer {
		t.Fatalf("expected Engineer role, got %s", u.Role)
	}
	claims, err := svc.ParseToken(tok)
	if err != nil {
		t.Fatalf("expected valid token, got %v", err)
	}
	if claims.Username != "engineer" {
		t.Fatalf("expected username engineer, got %s", claims.Username)
	}
	if _, _, err := svc.Authenticate("engineer", "wrong"); err == nil {
		t.Fatalf("expected invalid password to fail")
	}
}
