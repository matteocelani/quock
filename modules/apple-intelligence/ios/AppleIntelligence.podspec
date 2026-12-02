Pod::Spec.new do |s|
  s.name           = 'AppleIntelligence'
  s.version        = '0.0.1'
  s.summary        = 'Runs chat turns on the system model behind Apple Intelligence.'
  s.description    = s.summary
  s.license        = 'MIT'
  s.author         = 'Matteo Celani'
  s.homepage       = 'https://github.com/matteocelani/quock'
  s.platforms      = {
    :ios => '17.0'
  }
  s.swift_version  = '5.9'
  s.source         = { git: 'https://github.com/matteocelani/quock.git' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  # The framework only exists from iOS 26: weak, so the app still launches on older releases.
  s.weak_frameworks = 'FoundationModels'

  s.source_files = "**/*.{h,m,swift}"
end
