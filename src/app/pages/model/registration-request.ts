export interface RegistrationRequest {
  username: string;
  password: string;
  nickname: string | null;
  dateOfBirth: string;
  country: string;
  indicativePhone: string | null;
  phone: string | null;
  gender: string | null;
  email: string;
  acceptedLegalTerms: boolean;
  returnSessionId?: number | null;
  returnCommunityId?: number | null;
  /** Language of the site at sign-up, so the confirmation email is written in it. */
  language?: 'pt' | 'en' | 'es';
}
