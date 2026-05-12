import { Redirect } from 'expo-router';

export default function Index() {
  // Later, we will check if a JWT token exists here. 
  // For now, always send them to Login.
  return <Redirect href="/(auth)/login" />;
}