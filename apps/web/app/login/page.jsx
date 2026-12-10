import {headers} from 'next/headers';
import {redirect} from 'next/navigation';
import Link from 'next/link';
import {authEnabled,openLocally} from '@tradethesis/auth';
import LoginForm from './form';
import '../site.css';
export const metadata={title:'Sign in — TradeThesis',robots:{index:false}};
export default async function Login(){
 // On your own computer with no login set up there is nothing to sign in to.
 if(openLocally((await headers()).get('host')))redirect('/app');
 return <main className="site login">
  <section className="login-art" aria-hidden="true">
   <Link href="/" className="brand" tabIndex={-1}>TradeThesis</Link>
   <blockquote>Write the reason<br/>down first.<br/><em>Then test it.</em></blockquote>
   <p>Paper trading research for Indian equities.</p>
  </section>
  <section className="login-panel">
   <Link href="/" className="back">← Home</Link>
   <h1>Sign in</h1>
   {authEnabled()?<LoginForm/>:<div className="setup" role="alert"><b>Login is not set up yet</b><p>Add <code>AUTH_EMAIL</code>, <code>AUTH_PASSWORD</code> (10 characters or more) and <code>AUTH_SECRET</code> (32 or more) to the server’s environment variables, then redeploy.</p></div>}
   <p className="fine">Private workspace. There is no public sign-up.</p>
  </section>
 </main>;
}
