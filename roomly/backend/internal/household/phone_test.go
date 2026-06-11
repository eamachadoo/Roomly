package household

import (
	"reflect"
	"testing"
)

func TestNormalizePhone(t *testing.T) {
	tests := []struct {
		name  string
		input string
		want  string
	}{
		{name: "Portuguese local", input: "912 345 678", want: "+351912345678"},
		{name: "canonical", input: "+351912345678", want: "+351912345678"},
		{name: "international prefix", input: "00351 912 345 678", want: "+351912345678"},
		{name: "country code without plus", input: "351912345678", want: "+351912345678"},
		{name: "formatted foreign", input: "+44 (20) 1234-5678", want: "+442012345678"},
		{name: "short legacy demo value", input: "123", want: "+351123"},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got, err := NormalizePhone(tt.input)
			if err != nil {
				t.Fatalf("NormalizePhone() error = %v", err)
			}
			if got != tt.want {
				t.Fatalf("NormalizePhone() = %q, want %q", got, tt.want)
			}
		})
	}
}

func TestNormalizePhoneRejectsInvalidValues(t *testing.T) {
	for _, input := range []string{"", "phone", "+012345678", "+3511234567890123"} {
		if _, err := NormalizePhone(input); err == nil {
			t.Fatalf("NormalizePhone(%q) expected an error", input)
		}
	}
}

func TestPhoneLookupCandidatesIncludesLegacyPortugueseValue(t *testing.T) {
	got, err := PhoneLookupCandidates("+351912345678")
	if err != nil {
		t.Fatalf("PhoneLookupCandidates() error = %v", err)
	}
	want := []string{"+351912345678", "351912345678", "00351912345678", "912345678"}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("PhoneLookupCandidates() = %#v, want %#v", got, want)
	}
}
