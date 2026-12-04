// Signs one request with the crate's MessageSigner, the same way the crate's own
// examples/rust/signing.rs does, but for the target, Signature-Agent and key
// given in the environment. Prints the three header lines; run.sh sends them.
use base64::{Engine, engine::general_purpose::URL_SAFE_NO_PAD};
use indexmap::IndexMap;
use std::time::Duration;
use web_bot_auth::{
    components::{CoveredComponent, DerivedComponent, HTTPField, HTTPFieldParameters, HTTPFieldParametersSet},
    keyring::Algorithm,
    message_signatures::{MessageSigner, UnsignedMessage},
};

struct Msg { authority: String, agent_member: String, input: String, sig: String }

impl UnsignedMessage for Msg {
    fn fetch_components_to_cover(&self) -> IndexMap<CoveredComponent, String> {
        IndexMap::from_iter([
            (CoveredComponent::Derived(DerivedComponent::Authority { req: false }), self.authority.clone()),
            (
                CoveredComponent::HTTP(HTTPField {
                    name: "signature-agent".to_string(),
                    parameters: HTTPFieldParametersSet(vec![HTTPFieldParameters::Key("sig1".to_string())]),
                }),
                self.agent_member.clone(),
            ),
        ])
    }
    fn register_header_contents(&mut self, signature_input: String, signature_header: String) {
        self.input = format!("sig1={signature_input}");
        self.sig = format!("sig1={signature_header}");
    }
}

fn main() {
    let env = |k: &str| std::env::var(k).unwrap_or_else(|_| panic!("{k} not set"));
    let authority = env("WBA_AUTHORITY");
    let agent_member = format!("\"{}\"", env("WBA_AGENT"));
    let key: Vec<u8> = URL_SAFE_NO_PAD.decode(env("WBA_D")).expect("d is base64url");
    let signer = MessageSigner { keyid: env("WBA_KID"), nonce: env("WBA_NONCE"), tag: "web-bot-auth".into() };
    let mut m = Msg { authority, agent_member: agent_member.clone(), input: String::new(), sig: String::new() };
    signer.generate_signature_headers_content(&mut m, Duration::from_secs(60), Algorithm::Ed25519, &key).unwrap();
    println!("Signature-Agent: sig1={agent_member}");
    println!("Signature-Input: {}", m.input);
    println!("Signature: {}", m.sig);
}
