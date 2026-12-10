// Sends visitors who are not signed in to the login page. API routes check for themselves too.
import {NextResponse} from 'next/server';
import {signedIn} from '@tradethesis/auth';
export function proxy(request){
 return signedIn(request)?NextResponse.next():NextResponse.redirect(new URL('/login',request.url));
}
export const config={matcher:['/app/:path*']};
