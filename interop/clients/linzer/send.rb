# frozen_string_literal: true
# Default mode mirrors linzer_http_get() from spec/integration/support/test_http_clients.rb
# as used by spec/integration/cloudflare_example_research_spec.rb at v0.8.2: Linzer::HTTP,
# covered component @authority, profile web_bot_auth(agent:). Only the key, the
# Signature-Agent URL and the target differ. The key is read at runtime, never written.
require "json"
require "linzer"
require "linzer/jws"

k = JSON.parse(File.read(ENV.fetch("KEY")))
key = Linzer::JWS.jwk_import(JWT::JWK.import(k.fetch("ed")))

uri = URI(ENV.fetch("TARGET"))
ua = "Linzer/#{Linzer::VERSION} (+https://github.com/nomadium/linzer)"
profile = Linzer::Signature::Profile.web_bot_auth(agent: k.fetch("url"))

case ENV["LINZER_MODE"]
when "agent-helper"
  # The gem's own Signature-Agent helper (README "Plain Linzer" example): Linzer.sign!
  # on a Net::HTTP request with the same profile. Same @authority component as the spec.
  req = Net::HTTP::Get.new(uri, {"user-agent" => ua})
  Linzer.sign!(req, key: key, label: "sig1", components: %w[@authority], profile: profile)
  res = Net::HTTP.start(uri.host, uri.port) { |h| h.request(req) }
  puts "HTTP #{res.code} #{res.body.to_s.strip}"
when "faraday"
  # The Faraday middleware, configured as faraday_client() in the same spec.
  require "linzer/faraday"   # README "Using Faraday"
  conn = Faraday.new(headers: {"user-agent" => ua}) do |b|
    b.request :http_signature, key: key, components: %w[@authority], profile: profile
  end
  res = conn.get(uri)
  puts "HTTP #{res.status} #{res.body.to_s.strip}"
else
  response = Linzer::HTTP.get(uri,
    key:                key,
    debug:              false,
    covered_components: %w[@authority],
    headers:            {"user-agent" => ua},
    profile:            profile,
    params:             {})
  puts "HTTP #{response.code} #{response.body.to_s.strip}"
end
