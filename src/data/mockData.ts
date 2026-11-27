export type ReportType = 'lost' | 'found';
export type ItemStatus = 'open' | 'in-review' | 'claimed' | 'resolved';
export type ClaimStatus = 'pending' | 'approved' | 'rejected';

export interface User {
  id: string;
  fullName: string;
  email: string;
  role: 'student' | 'admin';
  avatar: string;
}

export interface Item {
  id: string;
  ownerId: string;
  type: ReportType;
  title: string;
  category: string;
  location: string;
  reportedAt: string;
  status: ItemStatus;
  description: string;
  ownerName: string;
  imageUri?: string;
  reward?: string;
}

export interface Claim {
  id: string;
  itemId: string;
  claimantName: string;
  claimantEmail: string;
  message: string;
  status: ClaimStatus;
  submittedAt: string;
}
