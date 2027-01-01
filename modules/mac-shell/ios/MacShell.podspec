Pod::Spec.new do |s|
  s.name           = 'MacShell'
  s.version        = '1.0.0'
  s.summary        = "What only UIKit and AppKit reach in the Mac app: toolbar, menu bar, sidebar, windows."
  s.description    = s.summary
  s.license        = 'MIT'
  s.author         = 'Matteo Celani'
  s.homepage       = 'https://github.com/matteocelani/quock'
  s.platforms      = {
    :ios => '16.0'
  }
  s.swift_version  = '5.9'
  s.source         = { git: 'https://github.com/matteocelani/quock.git' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.source_files = "**/*.{h,m,swift}"
end
