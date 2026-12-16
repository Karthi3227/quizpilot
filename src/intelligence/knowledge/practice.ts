/** Format: see knowledge/index.ts. */
export const PRACTICE = `
= Data Science
# Statistics
mean | average; arithmetic mean | measure of central tendency | B | wiki:Arithmetic_mean | Sum of all values divided by how many there are. Strongly affected by outliers or extreme values.
median | | measure of central tendency | B | wiki:Median | Middle value of sorted data. Robust to outliers, so it is preferred for skewed data such as incomes.
mode | | measure of central tendency | B | wiki:Mode_(statistics) | Value that appears most frequently. The only measure of central tendency that works for categorical data.
standard deviation | | measure of dispersion | B | wiki:Standard_deviation | Measures how spread out values are around the mean. It is the square root of the variance and has the same units as the data.
variance | | measure of dispersion | B | wiki:Variance | Average of the squared deviations from the mean.
range | | measure of dispersion | B | wiki:Range_(statistics) | Difference between the largest and smallest values.
interquartile range | IQR | measure of dispersion | I | wiki:Interquartile_range | Difference between the third quartile and the first quartile, covering the middle 50% of the data. Used to detect outliers.
correlation | correlation coefficient; Pearson correlation | | B | wiki:Pearson_correlation_coefficient | Measures the strength and direction of the linear relationship between two variables, from −1 to 1. Zero means no linear relationship. It does not imply causation.
normal distribution | Gaussian distribution; bell curve; Gaussian | probability distribution | B | wiki:Normal_distribution | Symmetric, bell-shaped probability distribution in which the mean, median and mode are equal. About 68% of values lie within one standard deviation of the mean.
binomial distribution | | probability distribution; discrete probability distribution | I | wiki:Binomial_distribution | Number of successes in a fixed number of independent yes or no trials with the same probability.
Poisson distribution | | probability distribution; discrete probability distribution | I | wiki:Poisson_distribution | Number of events that occur in a fixed interval of time or space when they happen at a constant average rate.
skewness | skewed data; skewed distribution | | I | wiki:Skewness | Measure of the asymmetry of a distribution. In a positively (right) skewed distribution the tail extends to the right and the mean is greater than the median.
hypothesis testing | hypothesis test | | I | wiki:Statistical_hypothesis_test | Statistical procedure that uses sample data to decide whether there is enough evidence to reject a null hypothesis.
null hypothesis | | | I | wiki:Null_hypothesis | Default assumption that there is no effect or no difference between groups.
p-value | p value | | I | wiki:P-value | Probability of obtaining results at least as extreme as those observed, assuming the null hypothesis is true. A value below the significance level, often 0.05, leads to rejecting the null hypothesis.
Bayes' theorem | Bayes theorem; Bayes rule; Bayes' rule | | B | wiki:Bayes'_theorem | Updates the probability of a hypothesis given new evidence: P(A|B) = P(B|A) P(A) / P(B).
central limit theorem | CLT | | I | wiki:Central_limit_theorem | The distribution of sample means approaches a normal distribution as the sample size grows, whatever the shape of the population distribution.
sampling bias | selection bias | | I | wiki:Sampling_bias | The sample is collected so that some members of the population are more likely to be included than others, making it unrepresentative.
# Data preparation
data cleaning | data cleansing | data preparation step | B | wiki:Data_cleansing | Detecting and correcting or removing inaccurate, incomplete, duplicate or inconsistent records in a dataset.
exploratory data analysis | EDA | | B | wiki:Exploratory_data_analysis | Examining a dataset with summary statistics and plots to understand its main characteristics, patterns and anomalies before modeling.
imputation | mean imputation; missing value imputation | missing data technique; data preparation step | B | wiki:Imputation_(statistics) | Filling in missing values with substitutes such as the mean, median or mode.
outlier | outliers | | B | gloss | Data point that lies far away from most of the other observations.
feature | features; independent variable | | B | gloss | Input variable used by a model to make predictions. Also called an independent variable.
label | target variable; dependent variable; target | | B | gloss | Output or answer that a supervised model is trained to predict. Also called the dependent variable.
feature engineering | | data preparation step | B | gloss | Creating or transforming input variables from raw data, using domain knowledge, to improve model performance.
feature selection | | data preparation step | I | wiki:Feature_selection | Choosing a subset of the most relevant input variables and discarding irrelevant or redundant ones.
normalization | min-max scaling; min-max normalization; normalisation | feature scaling method; data preparation step | B | gloss | Rescales numeric features to a fixed range, usually 0 to 1, with (x − min) / (max − min).
standardization | z-score normalization; standardisation; z-score scaling | feature scaling method; data preparation step | B | skl:preprocessing | Rescales features to have a mean of 0 and a standard deviation of 1, by subtracting the mean and dividing by the standard deviation.
feature scaling | scaling | data preparation step | B | wiki:Feature_scaling | Putting numeric features on a similar scale so no feature dominates. Important for distance-based methods such as KNN and k-means, and not needed for tree-based models.
one-hot encoding | one hot encoding | categorical encoding method; data preparation step | B | gloss | Converts a categorical variable into binary columns, one for each category, with a single 1 and the rest 0. Suitable for categories with no order.
label encoding | ordinal encoding | categorical encoding method; data preparation step | B | skl:preprocessing_targets | Converts each category to an integer. The numbers imply an order, so it suits ordinal data.
class imbalance | imbalanced dataset; imbalanced data; class-imbalanced dataset | | B | gloss | One class has many more examples than another, so accuracy can be misleading, as in fraud detection.
SMOTE | synthetic minority over-sampling technique; synthetic minority oversampling technique | resampling technique | I | wiki:Oversampling_and_undersampling_in_data_analysis | Handles class imbalance by creating synthetic examples of the minority class by interpolating between neighbours.
structured data | | | B | wiki:Data_model | Data organized in a fixed format with rows and columns, such as a database table or spreadsheet.
unstructured data | | | B | wiki:Unstructured_data | Data without a predefined format, such as free text, images, audio and video.
categorical data | categorical variable; nominal data; categorical | data type | B | wiki:Categorical_variable | Data that represents groups or categories, such as color or country, rather than quantities.
big data | | | B | wiki:Big_data | Datasets too large or complex for traditional tools, described by volume, velocity and variety.
A/B testing | A/B test | | B | gloss | Compares two versions of something by randomly showing each to different users and measuring which performs better.
# Visualization
histogram | | plot; chart | B | wiki:Histogram | Shows the frequency distribution of a single numeric variable by grouping values into bins.
scatter plot | scatterplot; scatter diagram | plot; chart | B | wiki:Scatter_plot | Shows the relationship between two numeric variables as points. Useful for spotting correlation.
box plot | boxplot; box-and-whisker plot | plot; chart | B | wiki:Box_plot | Shows the median, quartiles and spread of data and highlights outliers.
bar chart | bar graph; bar plot | plot; chart | B | wiki:Bar_chart | Compares values across separate categories using rectangular bars.
line chart | line graph; line plot | plot; chart | B | wiki:Line_chart | Shows how a value changes over time as points joined by lines. Best for trends.
heatmap | heat map | plot; chart | B | wiki:Heat_map | Shows the values of a matrix as colors, often used for correlation matrices.

= Computer Vision
# Tasks
computer vision | CV | subset of ai | B | wiki:Computer_vision | Field of AI that enables computers to extract and understand information from images and videos.
image classification | image recognition | computer vision task | B | wiki:Computer_vision | Assigns one label to a whole image, such as cat or dog, without locating the object.
object detection | | computer vision task | B | wiki:Object_detection | Finds objects in an image and gives both their class and their location, drawn as bounding boxes.
semantic segmentation | | computer vision task; image segmentation type | I | wiki:Image_segmentation | Assigns a class label to every pixel of an image, without separating individual objects of the same class.
instance segmentation | | computer vision task; image segmentation type | I | wiki:Image_segmentation | Labels every pixel and also separates individual objects of the same class from each other.
image segmentation | segmentation | computer vision task | B | wiki:Image_segmentation | Divides an image into regions by assigning a label to every pixel.
optical character recognition | OCR | computer vision task | B | wiki:Optical_character_recognition | Converts images of typed, printed or handwritten text into machine-readable text.
facial recognition | face recognition | computer vision task | B | wiki:Facial_recognition_system | Identifies or verifies a person from an image of their face.
pose estimation | | computer vision task | I | wiki:Pose_(computer_vision) | Locates the key points or joints of a body in an image to determine its position.
# Image basics
pixel | pixels | | B | wiki:Pixel | Smallest element of a digital image, holding intensity or color values.
RGB | RGB image; RGB color model | color model | B | wiki:RGB_color_model | Color model that represents each pixel with three channels: red, green and blue, usually 0 to 255 each.
grayscale image | grayscale; greyscale; greyscale image | | B | wiki:Grayscale | Image with a single channel in which each pixel stores only intensity, usually 0 (black) to 255 (white).
thresholding | image thresholding | image processing technique | I | wiki:Thresholding_(image_processing) | Turns a grayscale image into a binary black and white image by comparing every pixel with a cutoff value.
Canny edge detector | Canny; Canny edge detection | edge detection method; image processing technique | I | wiki:Canny_edge_detector | Multi-stage edge detection: Gaussian smoothing, gradient computation, non-maximum suppression and hysteresis thresholding.
Sobel operator | Sobel; Sobel filter | edge detection method; image processing technique | I | wiki:Sobel_operator | Edge detection filter that approximates the gradient of image intensity in the horizontal and vertical directions.
edge detection | | image processing technique | B | wiki:Edge_detection | Finds boundaries of objects in an image, where brightness changes sharply.
Gaussian blur | Gaussian smoothing; Gaussian filter | image processing technique | I | wiki:Gaussian_blur | Smooths an image with a Gaussian function to reduce noise and detail.
histogram equalization | | image processing technique | I | wiki:Histogram_equalization | Improves image contrast by spreading out the most frequent intensity values.
# CNN components
convolution | convolutional layer; convolution layer; convolution operation | neural network layer; cnn layer | B | gloss | Slides a small filter or kernel over the input and computes dot products to produce a feature map of local features such as edges and textures.
filter | kernel; convolutional filter; convolution kernel | | B | gloss | Small matrix of learned weights that slides over an image in a CNN to detect a feature.
feature map | activation map; feature maps | | I | wiki:Convolutional_neural_network | Output of applying one filter to an input in a convolutional layer, showing where the feature occurs.
pooling | pooling layer; downsampling | neural network layer; cnn layer | B | gloss | Reduces the spatial size (height and width) of feature maps, which lowers computation and gives some tolerance to small shifts.
max pooling | max-pooling | neural network layer; cnn layer; pooling type | B | wiki:Convolutional_neural_network | Keeps only the largest value in each window of the feature map.
average pooling | | neural network layer; cnn layer; pooling type | B | wiki:Convolutional_neural_network | Replaces each window of the feature map by the mean of its values.
stride | | hyperparameter | B | gloss | Number of pixels the filter moves at each step of a convolution or pooling. A larger value gives a smaller output.
padding | zero padding; zero-padding; same padding | hyperparameter | B | wiki:Convolutional_neural_network | Adds extra pixels, usually zeros, around the border of the input so the spatial size is preserved and edge information is not lost.
flatten layer | flattening; flatten | neural network layer; cnn layer | B | https://keras.io/api/layers/reshaping_layers/flatten/ | Converts multi-dimensional feature maps into a one-dimensional vector before the fully connected layers.
fully connected layer | dense layer; fully-connected layer | neural network layer; cnn layer | B | gloss | Layer in which every neuron is connected to every neuron of the previous layer. Usually at the end of a CNN to make the final classification.
# Models and measures
YOLO | you only look once | object detection model | I | wiki:You_Only_Look_Once | Single-stage, real-time object detection model that predicts all bounding boxes and classes in one pass over the image.
R-CNN | region-based convolutional neural network; Faster R-CNN; Fast R-CNN | object detection model | I | wiki:Region_Based_Convolutional_Neural_Networks | Two-stage object detection: first proposes regions of interest, then classifies each one. Accurate but slower than single-stage detectors.
U-Net | UNet | image segmentation model; cnn architecture | I | wiki:U-Net | Encoder-decoder convolutional network with skip connections, designed for biomedical image segmentation.
AlexNet | | cnn architecture | I | wiki:AlexNet | Deep CNN that won the ImageNet challenge in 2012 and started the deep learning boom in vision.
VGG | VGGNet; VGG16; VGG-16 | cnn architecture | I | wiki:VGGNet | Deep CNN known for its uniform design using stacks of small 3 × 3 filters.
LeNet | LeNet-5 | cnn architecture | I | wiki:LeNet | Early CNN by Yann LeCun for recognizing handwritten digits.
vision transformer | ViT | | I | wiki:Vision_transformer | Applies the transformer architecture to images by splitting them into patches treated as tokens.
intersection over union | IoU; Jaccard index | object detection metric; evaluation metric | I | gloss | Overlap between a predicted and a true bounding box: area of their intersection divided by the area of their union.
non-maximum suppression | NMS; non-max suppression | | I | https://d2l.ai/chapter_computer-vision/anchor.html | Removes duplicate overlapping bounding boxes for the same object, keeping only the one with the highest confidence score.
bounding box | bounding boxes | | B | gloss | Rectangle drawn around an object in an image to show its location.
ImageNet | | dataset | B | wiki:ImageNet | Large dataset of over 14 million labeled images, widely used to train and compare image classifiers.
MNIST | MNIST dataset | dataset | B | wiki:MNIST_database | Dataset of 70,000 small grayscale images of handwritten digits from 0 to 9.

= Python and ML libraries
# Python
Python | | programming language | B | wiki:Python_(programming_language) | High-level, interpreted, dynamically typed programming language with simple syntax, widely used in data science and machine learning.
list | Python list; lists | python data type; mutable python data type; sequence type | B | py:tutorial/datastructures.html | Ordered, mutable collection written with square brackets. Elements can be changed, added and removed.
tuple | Python tuple; tuples | python data type; immutable python data type; sequence type | B | py:tutorial/datastructures.html | Ordered, immutable collection written with parentheses. Cannot be changed after it is created.
dictionary | dict; dictionaries; Python dictionary | python data type; mutable python data type | B | py:tutorial/datastructures.html | Stores key-value pairs in curly braces, with unique keys and fast lookup by key.
set | Python set; sets | python data type; mutable python data type | B | py:tutorial/datastructures.html | Unordered collection of unique elements. Duplicates are removed automatically.
string | str; strings | python data type; immutable python data type; sequence type | B | py:library/stdtypes.html | Immutable sequence of characters written in quotes.
def | def keyword | python keyword | B | py:tutorial/controlflow.html | Keyword used to define a function in Python.
lambda | lambda function; lambda expression; anonymous function | python keyword | B | py:tutorial/controlflow.html | Small anonymous function written in a single expression.
list comprehension | | | B | py:tutorial/datastructures.html | Concise way to build a list from an iterable in one line, such as [x * 2 for x in items].
len() | len; len function | python built-in function | B | py:library/functions.html | Built-in function that returns the number of items in an object.
range() | range function | python built-in function | B | py:library/functions.html | Built-in function that produces a sequence of integers, starting at 0 by default and excluding the stop value.
append() | append; list.append(); .append() | list method | B | py:tutorial/datastructures.html | List method that adds a single item to the end of the list.
pip | | python tool | B | py:installing/index.html | Package installer used to install Python libraries from the Python Package Index.
virtual environment | venv; virtualenv | python tool | B | py:tutorial/venv.html | Isolated Python environment with its own installed packages, so projects do not conflict.
Jupyter Notebook | Jupyter; Jupyter notebooks | python tool | B | wiki:Project_Jupyter | Interactive web-based environment that combines live code, output, plots and text in one document.
# Numerical and data libraries
NumPy | numpy library | python library; numerical computing library | B | np:user/whatisnumpy.html | Python library for fast numerical computing with multi-dimensional arrays (ndarray), vectorized operations and linear algebra.
ndarray | NumPy array; numpy arrays; NumPy arrays | | B | np:user/whatisnumpy.html | NumPy's multi-dimensional array of elements that all have the same data type. Faster and more memory-efficient than a Python list.
broadcasting | numpy broadcasting | | I | np:user/basics.broadcasting.html | NumPy rule that lets arithmetic work on arrays of different but compatible shapes by stretching the smaller one.
reshape() | np.reshape; reshape; np.reshape(); numpy.reshape() | numpy function | B | np:reference/generated/numpy.reshape.html | Gives a NumPy array a new shape without changing its data.
np.zeros() | np.zeros; numpy.zeros(); numpy.zeros | numpy function | B | np:reference/generated/numpy.zeros.html | Creates a new NumPy array of a given shape filled with zeros.
np.arange() | np.arange; numpy.arange(); arange() | numpy function | B | np:reference/generated/numpy.arange.html | Creates a NumPy array of evenly spaced values within an interval, with a given step.
np.linspace() | np.linspace; numpy.linspace(); linspace() | numpy function | I | np:reference/generated/numpy.linspace.html | Creates a NumPy array with a given number of evenly spaced values over an interval.
pandas | pandas library | python library; data analysis library | B | pd:getting_started/overview.html | Python library for data manipulation and analysis of tabular data, built around the DataFrame and Series.
DataFrame | pandas DataFrame; dataframes | pandas data structure | B | pd:user_guide/dsintro.html | Two-dimensional labeled table in pandas with rows and columns, where columns can have different types.
Series | pandas Series | pandas data structure | B | pd:user_guide/dsintro.html | One-dimensional labeled array in pandas, like a single column.
read_csv() | pd.read_csv(); pd.read_csv; pandas.read_csv(); read_csv | pandas function | B | pd:reference/api/pandas.read_csv.html | Loads a comma-separated values (CSV) file into a pandas DataFrame.
head() | df.head(); df.head; .head() | pandas method | B | pd:reference/api/pandas.DataFrame.head.html | Returns the first rows of a pandas DataFrame, five by default.
dropna() | df.dropna(); df.dropna; .dropna() | pandas method | B | pd:reference/api/pandas.DataFrame.dropna.html | Removes rows or columns with missing values from a pandas DataFrame.
fillna() | df.fillna(); df.fillna; .fillna() | pandas method | B | pd:reference/api/pandas.DataFrame.fillna.html | Replaces missing values (NaN) in a pandas DataFrame with a given value.
isnull() | df.isnull(); isna(); df.isna(); .isnull() | pandas method | B | pd:reference/api/pandas.DataFrame.isnull.html | Detects missing values in a pandas DataFrame, returning True where a value is missing.
describe() | df.describe(); .describe() | pandas method | B | pd:reference/api/pandas.DataFrame.describe.html | Generates summary statistics of a DataFrame's numeric columns: count, mean, standard deviation, minimum, quartiles and maximum.
groupby() | df.groupby(); groupby; .groupby() | pandas method | B | pd:reference/api/pandas.DataFrame.groupby.html | Splits a DataFrame into groups by the values of one or more columns, so an aggregate such as sum or mean can be applied to each group.
merge() | pd.merge(); df.merge(); pd.merge | pandas function | I | pd:reference/api/pandas.merge.html | Combines two DataFrames on common columns or keys, like a database join.
iloc | df.iloc; iloc[]; df.iloc[] | pandas indexer | I | pd:reference/api/pandas.DataFrame.iloc.html | Selects rows and columns of a DataFrame by integer position.
loc | df.loc; loc[]; df.loc[] | pandas indexer | I | pd:reference/api/pandas.DataFrame.loc.html | Selects rows and columns of a DataFrame by label or a boolean condition.
Matplotlib | matplotlib.pyplot; pyplot; matplotlib library | python library; visualization library | B | wiki:Matplotlib | Python plotting library for creating static, animated and interactive charts and graphs.
Seaborn | | python library; visualization library | B | https://seaborn.pydata.org/ | Python statistical data visualization library built on top of Matplotlib, with attractive default styles and high-level functions.
SciPy | | python library; numerical computing library | I | wiki:SciPy | Python library for scientific computing built on NumPy, with modules for optimization, integration, statistics and signal processing.
# Machine learning libraries
scikit-learn | sklearn; scikit learn | python library; machine learning library | B | wiki:Scikit-learn | Python library for classical machine learning: classification, regression, clustering, preprocessing and model selection, with a consistent fit and predict interface. Not designed for deep learning.
TensorFlow | | python library; machine learning library; deep learning framework | B | wiki:TensorFlow | Open-source deep learning framework developed by Google for building and training neural networks.
PyTorch | torch | python library; machine learning library; deep learning framework | B | wiki:PyTorch | Open-source deep learning framework developed by Meta (Facebook) AI, known for its dynamic computation graph.
Keras | | python library; machine learning library; deep learning framework | B | wiki:Keras | High-level, user-friendly neural network API in Python that runs on top of TensorFlow and other backends.
Hugging Face Transformers | Hugging Face; transformers library | python library; nlp library | B | wiki:Hugging_Face | Library that provides thousands of pre-trained transformer models for text, vision and audio tasks.
NLTK | natural language toolkit | python library; nlp library | B | wiki:Natural_Language_Toolkit | Python library for natural language processing used in teaching and research, with corpora and tools for tokenizing, stemming and tagging.
spaCy | | python library; nlp library | B | wiki:SpaCy | Fast, industrial-strength Python library for natural language processing in production.
OpenCV | cv2 | python library; computer vision library | B | wiki:OpenCV | Open-source library for computer vision and image processing in real time.
LangChain | | python library | I | wiki:LangChain | Framework for building applications on top of large language models by connecting prompts, models, tools and data.
fit() | .fit(); model.fit(); fit | scikit-learn method | B | skl:getting_started | Scikit-learn method that trains a model on the given training data.
predict() | .predict(); model.predict(); predict | scikit-learn method | B | skl:getting_started | Scikit-learn method that uses a trained model to produce outputs for new data.
transform() | .transform(); fit_transform() | scikit-learn method | I | skl:getting_started | Scikit-learn method that applies a learned preprocessing step, such as scaling, to data.
train_test_split | train_test_split(); train-test split | scikit-learn function | B | skl:cross_validation | Scikit-learn function that randomly splits data into training and test sets.
StandardScaler | StandardScaler() | scikit-learn class | B | skl:preprocessing | Scikit-learn class that standardizes features to zero mean and unit variance.
MinMaxScaler | MinMaxScaler() | scikit-learn class | I | skl:preprocessing | Scikit-learn class that rescales features to a given range, 0 to 1 by default.
`;
