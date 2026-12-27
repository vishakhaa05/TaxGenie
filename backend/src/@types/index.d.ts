import { UserDocument } from "../models/user.model";
import { SubscriptionDocument } from "../models/subscription.model";

declare global {
  namespace Express {
    interface User extends UserDocument {
      _id?: any;
      id?: string;
    }
    interface Request {
      user?: User | any;
      subscriptionInfo?: {
        isActive: boolean;
        daysRemaining: number;
        subscription: SubscriptionDocument;
      };
    }
  }
}
