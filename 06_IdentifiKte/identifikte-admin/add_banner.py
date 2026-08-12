import os
import glob

pages_dir = r'c:\Users\guzzz\OneDrive\Documents\Github\ops-portfolio\06_IdentifiKte\identifikte-admin\src\pages'
banner = '''      {/* Brand petrol top banner */}
      <div className="absolute top-0 left-0 right-0 h-[240px] bg-brand-petrol pointer-events-none z-0 border-b border-border-default" />'''

files = glob.glob(os.path.join(pages_dir, '*.jsx'))

for file in files:
    with open(file, 'r', encoding='utf-8') as f:
        content = f.read()
    
    # Check if we already have the banner
    if 'bg-brand-petrol pointer-events-none' in content:
        continue
        
    modified = False
    
    lines = content.split('\n')
    for i, line in enumerate(lines):
        if '<div className="flex h-screen bg-surface-base' in line and '<Sidebar' in content:
            if 'relative' not in line:
                lines[i] = line.replace('"flex h-screen bg-surface-base', '"flex h-screen bg-surface-base relative')
            
            lines.insert(i + 1, banner)
            modified = True
            break
            
    if modified:
        with open(file, 'w', encoding='utf-8') as f:
            f.write('\n'.join(lines))
        print(f'Updated {os.path.basename(file)}')
