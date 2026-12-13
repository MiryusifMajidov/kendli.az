package az.kendli.feature.post

import androidx.core.content.FileProvider

/**
 * Shares the camera's target file with the camera app. Its own class (not FileProvider itself) so the
 * manifest merger never confuses it with a provider declared by another module.
 */
class PostFileProvider : FileProvider(R.xml.post_file_paths)
