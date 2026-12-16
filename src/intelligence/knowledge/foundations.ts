/** Format: see knowledge/index.ts. */
export const FOUNDATIONS = `
= AI fundamentals
# Core ideas
artificial intelligence | AI | | B | wiki:Artificial_intelligence | Field of computer science that builds machines able to perform tasks that normally need human intelligence, such as reasoning, learning, perception and decision making. Broader than machine learning, which is a subset of it.
Turing test | imitation game | | B | wiki:Turing_test | Proposed by Alan Turing in 1950. Checks whether a machine can show conversation behaviour indistinguishable from a human when questioned by a human judge.
narrow AI | weak AI; artificial narrow intelligence; ANI | type of ai | B | wiki:Weak_artificial_intelligence | AI designed for one specific task or a limited range of tasks, such as a chess program, spam filter or voice assistant. All AI in practical use today is of this kind.
general AI | strong AI; artificial general intelligence; AGI | type of ai | B | wiki:Artificial_general_intelligence | Hypothetical AI able to understand, learn and perform any intellectual task that a human can, across many different domains.
intelligent agent | rational agent; AI agent | | B | wiki:Intelligent_agent | Entity that perceives its environment through sensors and acts on it through actuators to achieve goals. A rational agent chooses the action that maximizes its expected performance measure.
expert system | | symbolic ai technique | B | wiki:Expert_system | Program that imitates the decision making of a human expert using a knowledge base of facts and if-then rules together with an inference engine.
inference engine | | | I | wiki:Inference_engine | Part of an expert system that applies logical rules to the knowledge base to deduce new information. Uses forward chaining or backward chaining.
knowledge base | | | B | wiki:Knowledge_base | Part of an expert system that stores facts and rules about a domain.
fuzzy logic | | symbolic ai technique | I | wiki:Fuzzy_logic | Logic in which truth values can be any real number between 0 and 1, so it handles partial truth and vague ideas such as "warm", instead of only true or false.
machine learning | ML | subset of ai | B | gloss | Subset of artificial intelligence in which systems learn patterns from data and improve with experience, without being explicitly programmed with rules for the task.
deep learning | DL | subset of ai | B | wiki:Deep_learning | Subset of machine learning that uses neural networks with many layers to learn representations of data automatically, without manual feature engineering.
explainable AI | XAI; explainability; interpretability | | I | wiki:Explainable_artificial_intelligence | Methods that let humans understand why an AI model made a decision or prediction. Important for trust in black-box models.
AI bias | algorithmic bias; unfair bias | | B | wiki:Algorithmic_bias | Systematic unfair results of a model towards some groups of people, often caused by unrepresentative or prejudiced training data.
# Search and planning
breadth-first search | BFS | search algorithm; uninformed search algorithm | B | wiki:Breadth-first_search | Explores a graph or tree level by level, visiting all neighbours at the present depth first. Uses a queue (first in, first out). Finds the shortest path when every step has equal cost.
depth-first search | DFS | search algorithm; uninformed search algorithm | B | wiki:Depth-first_search | Explores a graph or tree as far as possible along each branch before backtracking. Uses a stack (last in, first out) or recursion.
A* search | A star; A*; A* algorithm | search algorithm; informed search algorithm | I | wiki:A*_search_algorithm | Informed search that expands the node with the lowest f(n) = g(n) + h(n), the path cost so far plus a heuristic estimate of the remaining cost to the goal. Optimal when the heuristic is admissible.
greedy best-first search | best-first search | search algorithm; informed search algorithm | I | wiki:Best-first_search | Informed search that always expands the node that looks closest to the goal according to the heuristic h(n) only, ignoring the cost so far.
heuristic | heuristic function | | B | wiki:Heuristic_(computer_science) | Rule of thumb that estimates the cost or distance to the goal to guide a search quickly, without guaranteeing the best solution.
admissible heuristic | | | I | wiki:Admissible_heuristic | Heuristic that never overestimates the true cost of reaching the goal.
minimax | minimax algorithm | game-playing algorithm | I | wiki:Minimax | Decision algorithm for two-player turn-based games such as chess. One player maximizes the score while assuming the opponent minimizes it.
alpha-beta pruning | | game-playing algorithm | I | wiki:Alpha-beta_pruning | Improves minimax by cutting off branches of the game tree that cannot affect the final decision, so fewer nodes are evaluated with the same result.
hill climbing | | search algorithm; local search algorithm | I | wiki:Hill_climbing | Local search that repeatedly moves to a better neighbouring solution and can get stuck at a local maximum.
genetic algorithm | evolutionary algorithm | search algorithm; optimization technique | I | wiki:Genetic_algorithm | Optimization inspired by natural selection. A population of candidate solutions evolves through selection, crossover and mutation, judged by a fitness function.

= Machine Learning
# Learning paradigms
supervised learning | supervised machine learning | learning paradigm | B | gloss | Training a model from labeled data, where each example has features and a known correct output or label. Used for classification and regression.
unsupervised learning | unsupervised machine learning | learning paradigm | B | gloss | Finding hidden patterns, structure or groups in unlabeled data, without known outputs. Includes clustering and dimensionality reduction.
semi-supervised learning | | learning paradigm | I | gloss | Training on a small amount of labeled data combined with a large amount of unlabeled data. Useful when labels are expensive.
reinforcement learning | RL | learning paradigm | B | gloss | An agent learns by trial and error, interacting with an environment and receiving rewards or penalties, to find a policy that maximizes cumulative reward.
self-supervised learning | | learning paradigm | I | gloss | Creates its own labels from unlabeled data, for example by hiding part of the input and predicting it. Used to pre-train language models.
classification | classification model; classification problem; classification task | supervised learning task | B | gloss | Supervised task that predicts a discrete category or class label, such as spam or not spam.
regression | regression model; regression problem; regression task | supervised learning task | B | gloss | Supervised task that predicts a continuous numerical value, such as a house price or temperature.
clustering | cluster analysis | unsupervised learning task | B | gloss | Unsupervised task that groups similar data points together without using labels, such as customer segmentation.
policy | | | I | gloss | In reinforcement learning, the agent's strategy: a mapping from states to actions.
reward | reward signal | | B | gloss | In reinforcement learning, the numerical feedback from the environment after an agent takes an action in a state.
Q-learning | | reinforcement learning algorithm | I | gloss | Model-free reinforcement learning algorithm that learns the value of taking an action in a state, using the Bellman equation and a Q-table.
# Algorithms
linear regression | | supervised learning algorithm; regression algorithm | B | gloss | Models the relationship between features and a continuous numeric target as a straight line or weighted sum, usually fitted by minimizing the squared error (least squares).
logistic regression | | supervised learning algorithm; classification algorithm | B | gloss | Classification algorithm that outputs a probability between 0 and 1 by applying the sigmoid function to a linear combination of features. Despite its name it is used for binary classification, not regression.
decision tree | decision trees | supervised learning algorithm; classification algorithm; regression algorithm | B | skl:tree | Predicts by asking a series of if-then questions on features, splitting the data at internal nodes and giving the result at leaf nodes. Splits are chosen with information gain, entropy or Gini impurity. Easy to interpret but prone to overfitting.
random forest | random forests | supervised learning algorithm; classification algorithm; regression algorithm; ensemble method; bagging method | B | skl:ensemble | Ensemble of many decision trees, each trained on a random bootstrap sample with random subsets of features. Combines them by majority vote or averaging, which reduces overfitting and variance compared with a single tree.
support vector machine | SVM; support vector machines | supervised learning algorithm; classification algorithm | B | skl:svm | Finds the hyperplane that separates classes with the maximum margin. The closest training points are the support vectors. Kernels handle non-linear boundaries.
kernel trick | kernel function; kernel method | | I | wiki:Kernel_method | Lets an SVM separate data that is not linearly separable by implicitly mapping it to a higher-dimensional space without computing the coordinates.
k-nearest neighbors | KNN; k-NN; k nearest neighbours; k nearest neighbors; k-nearest neighbours | supervised learning algorithm; classification algorithm; regression algorithm; lazy learning algorithm | B | skl:neighbors | Lazy, instance-based algorithm that stores the training data and classifies a new point by the majority class of its k closest neighbours, using a distance such as Euclidean. Has no real training phase.
naive Bayes | naïve Bayes; naive Bayes classifier | supervised learning algorithm; classification algorithm; probabilistic classifier | B | skl:naive_bayes | Probabilistic classifier based on Bayes' theorem that assumes features are conditionally independent of each other given the class. Popular for spam filtering and text classification.
k-means | k-means clustering; kmeans; k means | unsupervised learning algorithm; clustering algorithm | B | skl:clustering | Partitions data into k clusters by assigning each point to the nearest centroid and recomputing centroids as the mean until they stop moving. The number of clusters k must be chosen in advance.
hierarchical clustering | agglomerative clustering | unsupervised learning algorithm; clustering algorithm | I | skl:clustering | Builds a tree of nested clusters by merging or splitting them, shown as a dendrogram. Does not need the number of clusters in advance.
DBSCAN | density-based clustering | unsupervised learning algorithm; clustering algorithm | I | skl:clustering | Density-based clustering that groups points packed closely together, finds clusters of arbitrary shape and marks points in low-density regions as noise or outliers. Does not need the number of clusters.
principal component analysis | PCA | unsupervised learning algorithm; dimensionality reduction technique | B | skl:decomposition | Dimensionality reduction that projects data onto new orthogonal axes, the principal components, which capture the maximum variance.
linear discriminant analysis | LDA | supervised learning algorithm; dimensionality reduction technique; classification algorithm | I | wiki:Linear_discriminant_analysis | Supervised dimensionality reduction that finds a projection maximizing separation between classes relative to the spread within classes.
t-SNE | t-distributed stochastic neighbor embedding; TSNE | unsupervised learning algorithm; dimensionality reduction technique | I | wiki:T-distributed_stochastic_neighbor_embedding | Non-linear dimensionality reduction used mainly to visualize high-dimensional data in two or three dimensions while keeping similar points close.
dimensionality reduction | | unsupervised learning task | B | wiki:Dimensionality_reduction | Reducing the number of input features or variables while keeping most of the important information. Speeds up training and helps against the curse of dimensionality.
Apriori | Apriori algorithm | unsupervised learning algorithm; association rule algorithm | I | wiki:Apriori_algorithm | Association rule mining algorithm that finds frequent itemsets in transactions, for example in market basket analysis.
# Ensembles
ensemble learning | ensemble; ensemble methods; ensemble method | | B | skl:ensemble | Combines the predictions of several models to obtain better performance than any single model.
bagging | bootstrap aggregating; bootstrap aggregation | ensemble method | I | skl:ensemble | Ensemble technique that trains models independently in parallel on random bootstrap samples and averages or votes on their results. Mainly reduces variance.
boosting | | ensemble method | I | gloss | Ensemble technique that trains weak learners sequentially, each one focusing on correcting the errors of the previous ones. Mainly reduces bias.
gradient boosting | gradient boosted trees; gradient boosting machine; GBM | supervised learning algorithm; ensemble method; boosting method | I | skl:ensemble | Boosting in which each new tree is fitted to the residual errors, the negative gradient of the loss, of the current ensemble.
AdaBoost | adaptive boosting | supervised learning algorithm; ensemble method; boosting method | I | skl:ensemble | Boosting algorithm that increases the weights of misclassified training examples so that later weak learners focus on them.
XGBoost | extreme gradient boosting | supervised learning algorithm; ensemble method; boosting method; python library | I | wiki:XGBoost | Optimized, regularized and fast library implementation of gradient boosted decision trees, popular for tabular data competitions.
stacking | stacked generalization | ensemble method | I | skl:ensemble | Ensemble technique that trains a meta-model to combine the predictions of several different base models.
# Model fitting
overfitting | overfit; overfits | | B | gloss | The model learns the training data too closely, including noise, so it performs very well on training data but poorly on new, unseen test data. Low bias and high variance. Reduced with more data, regularization, simpler models, dropout or early stopping.
underfitting | underfit; underfits | | B | gloss | The model is too simple to capture the underlying pattern, so it performs poorly on both the training data and new data. High bias and low variance.
generalization | generalize | | B | gloss | A model's ability to make correct predictions on new, previously unseen data rather than only the training data.
bias-variance tradeoff | bias-variance trade-off; bias variance tradeoff | | I | wiki:Bias-variance_tradeoff | Balance between error from overly simple assumptions (bias) and error from sensitivity to the training set (variance). Making a model more complex lowers bias but raises variance.
high bias | | | I | wiki:Bias-variance_tradeoff | Error from overly simple assumptions in the model, which causes underfitting.
high variance | | | I | wiki:Bias-variance_tradeoff | Error from excessive sensitivity to small changes in the training set, which causes overfitting.
L1 regularization | lasso; lasso regression; L1 | regularization technique | I | gloss | Adds a penalty proportional to the sum of the absolute values of the weights. Can shrink some weights to exactly zero, producing sparse models and feature selection.
L2 regularization | ridge; ridge regression; L2; weight decay | regularization technique | I | gloss | Adds a penalty proportional to the sum of the squares of the weights. Shrinks weights towards zero but rarely makes them exactly zero.
elastic net | elasticnet | regularization technique | I | skl:linear_model | Linear model regularization that combines both the L1 and L2 penalties.
regularization | regularisation | | B | gloss | Any technique that reduces overfitting, usually by adding a penalty on model complexity or large weights to the loss function.
hyperparameter | hyperparameters | | B | gloss | Setting chosen before training rather than learned from the data, such as the learning rate, the number of trees, the batch size or k in k-nearest neighbors.
parameter | model parameters; parameters; weights and biases | | B | gloss | Values a model learns from the data during training, such as weights and biases.
grid search | | hyperparameter tuning method | I | skl:grid_search | Hyperparameter tuning method that exhaustively tries every combination from a specified set of values.
random search | randomized search | hyperparameter tuning method | I | skl:grid_search | Hyperparameter tuning method that samples random combinations from given ranges instead of trying them all.
cross-validation | cross validation; k-fold cross-validation; k-fold cross validation | model validation technique | B | skl:cross_validation | Splits the data into k folds, trains on k − 1 of them and validates on the remaining fold, rotating so every fold is used once. Gives a more reliable estimate of how well a model generalizes.
training set | training data | | B | gloss | Subset of the dataset used to fit the model and learn its parameters.
validation set | validation data | | B | gloss | Subset of the dataset used during development to tune hyperparameters and choose between models, separate from the test set.
test set | test data | | B | gloss | Held-out subset of the dataset used only at the end for an unbiased evaluation of the final model on unseen data.
data leakage | leakage; target leakage | | I | wiki:Leakage_(machine_learning) | Information from outside the training set, such as test data or the target, is used during training, which gives overly optimistic performance that does not hold in real use.
curse of dimensionality | | | I | wiki:Curse_of_dimensionality | Problems that appear as the number of features grows: data becomes sparse, distances become less meaningful and much more data is needed.
# Evaluation
confusion matrix | | classification evaluation tool | B | gloss | Table that summarizes a classifier's correct and incorrect predictions by class, with counts of true positives, true negatives, false positives and false negatives.
accuracy | | classification metric; evaluation metric | B | gloss | Fraction of all predictions that are correct: (TP + TN) / total. Misleading for imbalanced datasets.
precision | positive predictive value | classification metric; evaluation metric | B | gloss | Of all examples predicted positive, the fraction that are actually positive: TP / (TP + FP). Important when false positives are costly.
recall | sensitivity; true positive rate; TPR | classification metric; evaluation metric | B | gloss | Of all actual positive examples, the fraction the model correctly found: TP / (TP + FN). Important when false negatives are costly, such as missing a disease.
specificity | true negative rate; TNR | classification metric; evaluation metric | I | wiki:Sensitivity_and_specificity | Of all actual negative examples, the fraction correctly identified as negative: TN / (TN + FP).
F1-score | F1; F1 score; f-measure; F1 measure | classification metric; evaluation metric | B | gloss | Harmonic mean of precision and recall. Useful for imbalanced classes because it balances both.
ROC curve | receiver operating characteristic; ROC | classification evaluation tool | I | gloss | Plot of the true positive rate against the false positive rate at different classification thresholds.
AUC | area under the curve; area under the ROC curve; AUC-ROC; ROC-AUC; ROC AUC | classification metric; evaluation metric | I | gloss | Area under the ROC curve, between 0 and 1. Probability that a random positive example is ranked above a random negative one. A value of 0.5 means random guessing.
false positive | type I error; type 1 error | | B | gloss | The model predicts the positive class but the actual class is negative, such as a legitimate email marked as spam.
false negative | type II error; type 2 error | | B | gloss | The model predicts the negative class but the actual class is positive, such as a sick patient classified as healthy.
true positive | | | B | gloss | The model correctly predicts the positive class.
true negative | | | B | gloss | The model correctly predicts the negative class.
mean squared error | MSE | regression metric; evaluation metric; loss function; regression loss function | B | gloss | Average of the squared differences between predicted and actual values. Penalizes large errors heavily.
mean absolute error | MAE | regression metric; evaluation metric; loss function; regression loss function | B | gloss | Average of the absolute differences between predicted and actual values. Less sensitive to outliers than squared error.
root mean squared error | RMSE; root mean square error | regression metric; evaluation metric | B | gloss | Square root of the mean squared error, expressed in the same units as the target.
R-squared | R²; R2; coefficient of determination; R2 score | regression metric; evaluation metric | I | wiki:Coefficient_of_determination | Proportion of the variance in the target variable that is explained by the regression model. A value of 1 is a perfect fit.
silhouette score | silhouette coefficient | clustering metric; evaluation metric | I | skl:clustering | Measures clustering quality by comparing how close each point is to its own cluster with the nearest other cluster. Ranges from −1 to 1.
elbow method | | | I | wiki:Elbow_method_(clustering) | Chooses the number of clusters k in k-means by plotting the within-cluster sum of squares against k and looking for the bend.
# Trees and information
entropy | information entropy | impurity measure | I | gloss | Measure of randomness, disorder or impurity in a set of labels. It is zero when all examples belong to one class and highest when classes are equally mixed.
information gain | | split criterion | I | gloss | Reduction in entropy after splitting a dataset on a feature. Decision trees choose the split with the highest value.
Gini impurity | Gini index; Gini | impurity measure; split criterion | I | gloss | Probability of misclassifying a randomly chosen element if it were labeled by the class distribution of the node. Used by CART decision trees to choose splits.
pruning | tree pruning | | I | wiki:Decision_tree_pruning | Removing branches of a decision tree that add little predictive power, which reduces its size, complexity and overfitting.
centroid | cluster center; cluster centre | | B | gloss | The center of a cluster, calculated as the mean of its points in k-means.
`;
