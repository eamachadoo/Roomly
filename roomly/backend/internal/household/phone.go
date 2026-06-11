package household

import (
	"fmt"
	"strings"
	"unicode"
)

const defaultDialCode = "351"

// NormalizePhone converts accepted input to an E.164-like representation.
// Legacy numbers without a country code are treated as Portuguese numbers.
func NormalizePhone(value string) (string, error) {
	compact := compactPhone(value)
	if compact == "" {
		return "", fmt.Errorf("phone number is required")
	}

	if strings.HasPrefix(compact, "00") {
		compact = "+" + compact[2:]
	}

	if strings.HasPrefix(compact, "+") {
		digits := compact[1:]
		if !onlyDigits(digits) || len(digits) < 6 || len(digits) > 15 || digits[0] == '0' {
			return "", fmt.Errorf("invalid phone number")
		}
		return "+" + digits, nil
	}

	if !onlyDigits(compact) {
		return "", fmt.Errorf("invalid phone number")
	}

	// Accept values saved by older Roomly builds without the leading plus.
	if strings.HasPrefix(compact, defaultDialCode) && len(compact) >= 11 && len(compact) <= 15 {
		return "+" + compact, nil
	}

	// The original app stored Portuguese national numbers directly.
	canonical := "+" + defaultDialCode + compact
	if len(canonical)-1 < 6 || len(canonical)-1 > 15 {
		return "", fmt.Errorf("invalid phone number")
	}
	return canonical, nil
}

// PhoneLookupCandidates returns canonical and legacy representations so old
// records and clients continue to work during the format transition.
func PhoneLookupCandidates(value string) ([]string, error) {
	canonical, err := NormalizePhone(value)
	if err != nil {
		return nil, err
	}

	digits := strings.TrimPrefix(canonical, "+")
	candidates := []string{
		canonical,
		digits,
		"00" + digits,
	}
	if strings.HasPrefix(digits, defaultDialCode) {
		candidates = append(candidates, strings.TrimPrefix(digits, defaultDialCode))
	}

	raw := compactPhone(value)
	if raw != "" {
		candidates = append(candidates, raw)
	}

	seen := make(map[string]struct{}, len(candidates))
	result := make([]string, 0, len(candidates))
	for _, candidate := range candidates {
		if candidate == "" {
			continue
		}
		if _, exists := seen[candidate]; exists {
			continue
		}
		seen[candidate] = struct{}{}
		result = append(result, candidate)
	}
	return result, nil
}

func compactPhone(value string) string {
	var builder strings.Builder
	for _, r := range strings.TrimSpace(value) {
		if unicode.IsSpace(r) || r == '(' || r == ')' || r == '.' || r == '-' {
			continue
		}
		builder.WriteRune(r)
	}
	return builder.String()
}

func onlyDigits(value string) bool {
	if value == "" {
		return false
	}
	for _, r := range value {
		if r < '0' || r > '9' {
			return false
		}
	}
	return true
}
