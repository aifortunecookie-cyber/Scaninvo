require 'xcodeproj'

project_path = 'ios/App.xcodeproj'
project = Xcodeproj::Project.open(project_path)

# Find the file reference (or create it)
file_name = 'GoogleService-Info.plist'
file_path_in_group = 'App/GoogleService-Info.plist' # Relative to project root, assuming it's in ios/App/
# Note: The user placed it in ios/App/GoogleService-Info.plist. The project root is ios/.
# So the path relative to project root is 'App/GoogleService-Info.plist'.

# Get the 'App' group
group = project.main_group['App']
unless group
  puts "Error: 'App' group not found!"
  exit 1
end

# Remove existing reference if any (to avoid duplicates)
existing_ref = group.files.find { |f| f.path == file_name }
existing_ref.remove_from_project if existing_ref

# Add the file to the group
file_ref = group.new_reference(file_name)

# Add the file to the main target
target_name = 'App'
target = project.targets.find { |t| t.name == target_name }
unless target
  puts "Error: Target '#{target_name}' not found!"
  exit 1
end

target.add_resources([file_ref])

project.save

puts "Successfully added #{file_name} to #{target_name} target."
