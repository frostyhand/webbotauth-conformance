# frozen_string_literal: true
# Mirrors linzer_http_get() from spec/integration/support/test_http_clients.rb as used
# by spec/integration/cloudflare_example_research_spec.rb. Only the key, the
# Signature-Agent URL and the target differ. The key is read at runtime, never written.
require "json"
require "linzer"
require "linzer/jws"

k = JSON.parse(File.read(ENV.fetch("KEY")))
key = Linzer::JWS.jwk_import(JWT::JWK.import(k.fetch("ed")))

uri = URI(ENV.fetch("TARGET"))
headers = {
  "signature-agent" => %("#{k.fetch("url")}"),   # spec: %("#{uri}") (a bare sf-string)
  "user-agent"      => "Linzer/#{Linzer::VERSION} (+https://github.com/nomadium/linzer)"
}

if ENV["LINZER_MODE"] == "agent-helper"
  # Supplemental, NOT what the cited spec does: the gem's own Signature-Agent helper
  # (README "Plain Linzer" example), Linzer.sign! with
  # Linzer::Signature::Profile.web_bot_auth(agent: url), which injects and covers a
  # dictionary-form Signature-Agent. Same @authority component as the spec.
  req = Net::HTTP::Get.new(uri, {"user-agent" => headers["user-agent"]})
  Linzer.sign!(req, key: key, label: "sig1", components: %w[@authority],
    profile: Linzer::Signature::Profile.web_bot_auth(agent: k.fetch("url")))
  res = Net::HTTP.start(uri.host, uri.port) { |h| h.request(req) }
  puts "HTTP #{res.code} #{res.body.to_s.strip}"
  exit
end

response = Linzer::HTTP.get(uri,
  key:                key,
  debug:              false,
  covered_components: %w[@authority signature-agent],
  headers:            headers,
  profile:            :web_bot_auth,
  params:             {})
puts "HTTP #{response.code} #{response.body.to_s.strip}"
