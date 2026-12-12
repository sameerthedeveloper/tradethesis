'use client';
// A script that runs while the HTML is parsed. React warns about script tags it renders in the browser,
// so there it is marked as plain text. See Next's guide "preventing flash before hydration".
export default function InlineScript({html}){
 return <script type={typeof window==='undefined'?'text/javascript':'text/plain'} suppressHydrationWarning dangerouslySetInnerHTML={{__html:html}}/>;
}
